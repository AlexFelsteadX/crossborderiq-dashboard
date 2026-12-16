// Shared shape and wording for the structured "What this means for you" brief.
// The route validates against these rules and the panel and PDF render from them,
// so the brief format cannot drift between the two.

import type { Gap } from "@/lib/gap-engine"

export const BRIEF_MAX_GAPS = 3
export const BRIEF_MAX_WORDS = 120
export const BRIEF_HEADLINE_MAX_WORDS = 20

export const WHERE_LABEL = "Where you stand:"
export const NEXT_LABEL = "What to do next:"

export interface BriefBlock {
  gap: string
  where_you_stand: string
  next_step: string
}

export interface StructuredBrief {
  headline: string
  blocks: BriefBlock[]
  moreGaps: number
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

export function moreGapsLine(n: number): string | null {
  if (n <= 0) return null
  return n === 1 ? "1 more gap is shown in the cards above." : `${n} more gaps are shown in the cards above.`
}

export function totalBriefWords(brief: StructuredBrief): number {
  let n = countWords(brief.headline)
  for (const b of brief.blocks) {
    n += countWords(b.gap) + countWords(WHERE_LABEL) + countWords(b.where_you_stand)
    n += countWords(NEXT_LABEL) + countWords(b.next_step)
  }
  const more = moreGapsLine(brief.moreGaps)
  if (more) n += countWords(more)
  return n
}

const BANNED = /\b(transactional|postures?|headroom|leverag(e|es|ed|ing)|strategic value|operational layer|positioned|free)\b/i

function isOneSentence(s: string): boolean {
  return !/[.!?]\s+\S/.test(s.trim())
}

function numbersIn(s: string): string[] {
  return s.match(/\d+(?:\.\d+)?/g) ?? []
}

// Rejects any output that breaks the format rules, so a drifting response is
// retried or dropped rather than shown.
export function validateBrief(
  brief: StructuredBrief,
  briefGaps: Gap[],
  totalGaps: number,
  peerLabel: string,
): string | null {
  if (brief.blocks.length !== briefGaps.length) return "block count"
  const all = [brief.headline, ...brief.blocks.flatMap((b) => [b.where_you_stand, b.next_step])]
  for (const t of all) {
    if (!t.trim()) return "empty field"
    if (/[\u2014]/.test(t)) return "em dash"
    if (/\bthis program\b/i.test(t)) return "this program"
    if (BANNED.test(t)) return "banned word"
    if (/[*#]/.test(t)) return "markdown"
    if (!isOneSentence(t)) return "more than one sentence"
  }
  if (countWords(brief.headline) > BRIEF_HEADLINE_MAX_WORDS) return "headline length"
  const headlineAllowed = new Set([String(totalGaps), ...numbersIn(peerLabel)])
  if (numbersIn(brief.headline).some((n) => !headlineAllowed.has(n))) return "headline figure"
  for (let i = 0; i < briefGaps.length; i++) {
    const g = briefGaps[i]
    const b = brief.blocks[i]
    if (/\d/.test(b.next_step)) return "number in next step"
    const allowed = new Set([
      ...numbersIn(`${g.user_position} ${g.peer_stat} ${g.peer_label}`),
      String(g.peer_base),
      ...(g.member_rating !== undefined ? [String(g.member_rating), "7"] : []),
      ...(g.peer_share !== undefined ? [String(g.peer_share), "6", "7"] : []),
    ])
    if (numbersIn(b.where_you_stand).some((n) => !allowed.has(n))) return "figure not in gap"
  }
  if (totalBriefWords(brief) > BRIEF_MAX_WORDS) return "total length"
  return null
}
