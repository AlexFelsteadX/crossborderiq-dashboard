import { NextResponse } from "next/server"
import { generateText, Output } from "ai"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import {
  BRIEF_MAX_GAPS,
  BRIEF_MAX_WORDS,
  NEXT_LABEL,
  WHERE_LABEL,
  countWords,
  moreGapsLine,
  validateBrief,
  type StructuredBrief,
} from "@/lib/gap-brief-format"
import {
  benchmarkCoverage,
  computeGaps,
  headlinePeerLabel,
  type Gap,
  type OwnAnswerRow,
  type PeerRow,
} from "@/lib/gap-engine"

export const dynamic = "force-dynamic"

const MODEL = "anthropic/claude-sonnet-4.6"

const SYSTEM_PROMPT = `You are CBIQ's insights writer. You write a short, structured brief for a Global Mobility leader about how their program compares with peers.

Figures:
- Use only the figures in the gaps array of the input JSON. Never invent, recalculate, round, or extrapolate a number.
- Do not cite any other benchmark figure, including investment, pressure, expectation, or technology figures, even if they appear in the input.
- Never mention any organization by name.

Voice:
- Address the reader as "you" and "your program". Never write "this program".
- Do not describe or guess what the reader's program is doing, why they gave an answer or rating, or what a rating means or suggests. State the rating or answer and the peer figure only.
- Plain words. Do not use: transactional, posture, headroom, leverage, strategic value, operational layer, positioned.
- US English. No em dashes. "Global Mobility" capitalized. Plain text in every field: no markdown, no asterisks, no labels.

Return:
- headline: one sentence of 20 words or fewer saying how many gaps there are (total_gaps) and against which peer group (headline_peer_label).
- blocks: exactly one entry per item in the gaps array, in the order given.
  - gap: that gap's dimension, copied exactly.
  - where_you_stand: ONE sentence of 22 words or fewer stating your position and the peer figure from that gap only.
  - next_step: ONE sentence of 16 words or fewer giving a practical first action you could take this quarter. No numbers. No claims about what peers or other organizations do. Write it plainly as a suggested first step.

The headline, every where_you_stand and every next_step together must total no more than word_budget words. Write nothing else: no scene-setting, no closing, no summary.`

const BRIEF_WORD_MARGIN = 15

const BRIEF_SCHEMA = z.object({
  headline: z.string(),
  blocks: z.array(
    z.object({
      gap: z.string(),
      where_you_stand: z.string(),
      next_step: z.string(),
    }),
  ),
})

// Bump to invalidate every previously cached brief when the prompt or payload
// contract changes.
const BRIEF_CACHE_VERSION = "v4"

// Best-effort per-instance cache: brief is kept until the user's answers or the
// peer pool watermark changes (spec section 3).
const briefCache = new Map<string, StructuredBrief>()

function watermark(own: OwnAnswerRow[], peer: PeerRow[]): string {
  const o = own
    .map((r) => `${r.q_code}=${r.answer_option}`)
    .sort()
    .join("|")
  const p = peer.reduce((a, r) => a + Number(r.respondents || 0), 0)
  let h = 0
  const s = `${o}#${p}#${peer.length}`
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return String(h)
}

export async function GET() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "not_logged_in" }, { status: 401 })

  const [{ data: tierData }, { data: trialData }] = await Promise.all([
    supabase.rpc("current_tier"),
    supabase.rpc("get_trial_status"),
  ])
  const tier = (tierData as string) || "free"
  const onTrial = Boolean((trialData as { on_trial?: boolean } | null)?.on_trial)

  // Strict paid signal. Kept intact but DORMANT: no standalone paid Premium tier
  // has launched yet, so this is not what gates the experience today. When that
  // tier ships, delete the trial allowance in `entitled` below and this line
  // becomes the live gate again with no other changes.
  const isPaid = (tier === "premium" && !onTrial) || tier === "vendor"

  // Effective entitlement used for every gate today: all Premium accounts
  // (currently all on trial) and vendors receive the full experience — full gap
  // map, brief, and PDF. Remove `(tier === "premium" && onTrial)` to re-engage
  // the paywall for trials when the paid tier launches.
  const entitled = isPaid || (tier === "premium" && onTrial)

  // 1) The caller's own answers. RPC missing / not-yet-applied -> empty state.
  const ownRes = await supabase.rpc("get_my_workforce_response")
  if (ownRes.error) {
    return NextResponse.json({ hasResponse: false, isPaid, entitled, tier, onTrial, engineReady: false })
  }
  const own = (ownRes.data ?? []) as OwnAnswerRow[]
  if (!own.length) {
    return NextResponse.json({ hasResponse: false, isPaid, entitled, tier, onTrial, engineReady: true })
  }

  const first = own[0]
  const segments = {
    region_group: first.region_group ?? null,
    industry_group: first.industry_group ?? null,
    size_band: first.size_band ?? null,
  }

  // 2) Peer distribution (anonymity floor + widening enforced in SQL).
  const peerRes = await supabase.rpc("get_workforce_peer_distribution", {
    p_industry: segments.industry_group,
    p_region: segments.region_group,
    p_size: segments.size_band,
  })
  if (peerRes.error) {
    console.error("[v0] gap-brief peer distribution failed:", peerRes.error.message)
    return NextResponse.json({
      hasResponse: true,
      engineReady: true,
      peerFailed: true,
      isPaid,
      entitled,
      tier,
      onTrial,
      segments,
      totalGaps: 0,
      gaps: [],
      lockedPreviews: [],
      brief: null,
      briefFailed: false,
    })
  }
  const peer = (peerRes.data ?? []) as PeerRow[]

  // 3) Deterministic engine.
  const allGaps = computeGaps(own, peer)
  const peerLabel = headlinePeerLabel(allGaps)
  const coverage = benchmarkCoverage(own)
  const pullDate = new Date().toISOString().slice(0, 10)

  // Paywall boundary: unentitled callers never receive locked stats over the wire.
  const visibleGaps: Gap[] = entitled ? allGaps : allGaps.slice(0, 2)
  const lockedPreviews = entitled
    ? []
    : allGaps.slice(2).map((g) => ({ dimension: g.dimension, severity: g.severity }))

  // 4) Narrative layer — entitled accounts only, and never blocks the gap cards.
  let brief: StructuredBrief | null = null
  let briefFailed = false
  if (entitled && allGaps.length) {
    const key = `${BRIEF_CACHE_VERSION}:${user.id}:${watermark(own, peer)}`
    if (briefCache.has(key)) {
      brief = briefCache.get(key)!
    } else {
      // computeGaps already returns gaps sorted by severity, so these are the top 3.
      const briefGaps = allGaps.slice(0, BRIEF_MAX_GAPS)
      const moreGaps = allGaps.length - briefGaps.length
      const fixedWords =
        briefGaps.reduce((n, g) => n + countWords(g.dimension) + countWords(WHERE_LABEL) + countWords(NEXT_LABEL), 0) +
        countWords(moreGapsLine(moreGaps) ?? "")
      const payload = {
        total_gaps: allGaps.length,
        headline_peer_label: peerLabel,
        // Models overshoot word counts slightly, so ask for less than the hard limit.
        word_budget: BRIEF_MAX_WORDS - fixedWords - BRIEF_WORD_MARGIN,
        gaps: briefGaps.map((g) => ({
          dimension: g.dimension,
          severity: g.severity,
          user_position: g.user_position,
          peer_stat: g.peer_stat,
          peer_base: g.peer_base,
          peer_label: g.peer_label,
          ...(g.member_rating !== undefined && { member_rating_out_of_7: g.member_rating }),
          ...(g.peer_share !== undefined && { peer_share_rating_6_or_7_pct: g.peer_share }),
        })),
      }
      try {
        for (let attempt = 1; attempt <= 2 && !brief; attempt++) {
          const { output } = await generateText({
            model: MODEL,
            system: SYSTEM_PROMPT,
            prompt: JSON.stringify(payload),
            output: Output.object({ schema: BRIEF_SCHEMA }),
            temperature: 0.3,
            maxOutputTokens: 600,
          })
          const candidate: StructuredBrief = {
            headline: output.headline.trim(),
            // Gap names come from the engine, not the model, so they always match the cards.
            blocks: output.blocks.slice(0, briefGaps.length).map((b, i) => ({
              gap: briefGaps[i]?.dimension ?? b.gap,
              where_you_stand: b.where_you_stand.trim(),
              next_step: b.next_step.trim(),
            })),
            moreGaps,
          }
          const problem = validateBrief(candidate, briefGaps, allGaps.length, peerLabel)
          if (problem) {
            console.error(`[v0] gap-brief output rejected (attempt ${attempt}): ${problem}`)
            continue
          }
          brief = candidate
        }
        if (brief) briefCache.set(key, brief)
        else briefFailed = true
      } catch (err) {
        console.error("[v0] gap-brief AI generation failed:", (err as Error).message)
        brief = null
        briefFailed = true
      }
    }
  }

  return NextResponse.json({
    hasResponse: true,
    engineReady: true,
    isPaid,
    entitled,
    tier,
    onTrial,
    peerLabel,
    segments,
    totalGaps: allGaps.length,
    answeredQuestions: coverage.answered,
    trackedQuestions: coverage.tracked,
    gaps: visibleGaps,
    lockedPreviews,
    brief,
    briefFailed,
    generatedAt: pullDate,
  })
}
