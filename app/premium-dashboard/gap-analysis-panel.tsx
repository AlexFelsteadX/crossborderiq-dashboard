"use client"

import useSWR from "swr"
import Link from "next/link"
import { useState } from "react"
import { track } from "@vercel/analytics"
import { jsPDF } from "jspdf"
import type { Gap, Severity } from "@/lib/gap-engine"
import { PremiumInfo } from "@/components/dashboard/premium-info"
import { SEVERITY_DEFINITION } from "@/lib/premium-explainers"
import { moreGapsLine, type StructuredBrief } from "@/lib/gap-brief-format"
import { LockedPanel } from "@/components/dashboard/locked-panel"

interface GapBriefResponse {
  hasResponse: boolean
  engineReady?: boolean
  isPaid: boolean
  // Effective access gate. Currently true for all Premium (trial included) and
  // vendor accounts; the strict `isPaid` paywall is dormant until a paid tier
  // launches. Gate all unlocked UI on this, not on `isPaid`.
  entitled?: boolean
  tier: string
  onTrial: boolean
  peerFailed?: boolean
  peerLabel?: string
  segments?: { region_group: string | null; industry_group: string | null; size_band: string | null }
  totalGaps?: number
  answeredQuestions?: number
  trackedQuestions?: number
  gaps?: Gap[]
  lockedPreviews?: Array<{ dimension: string; severity: Severity }>
  brief?: StructuredBrief | null
  briefFailed?: boolean
  generatedAt?: string
}

const fetcher = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`gap-brief ${r.status}`)
  return r.json()
}

// Set to true to bring back the AI-written "What to do next" section on screen and in the PDF.
export const SHOW_GAP_BRIEF = false

// Shared with the dashboard's segment pre-fill so both use one request.
export const GAP_BRIEF_URL = SHOW_GAP_BRIEF ? "/api/gap-brief" : "/api/gap-brief?brief=0"

const BRIEF_HEADING = "What to do next"
const AI_BRIEF_DISCLOSURE = "Suggested first steps, written by AI from your gap analysis."

function peerDataLine(generatedAt?: string): string {
  return `Peer data as of ${generatedAt ?? new Date().toISOString().slice(0, 10)}. Figures carry their bases.`
}

const SEVERITY_CHIP: Record<Severity, string> = {
  critical: "bg-red-500/15 text-red-300 border-red-500/30",
  gap: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  attention: "bg-primary/15 text-primary border-primary/30",
}

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  gap: "Gap",
  attention: "Attention",
}

const RATING_SCALE = [0, 1, 2, 3, 4, 5, 6, 7]
const STRONG_RATING_MIN = 6

function ratingCaption(rating: number): string {
  return `Your rating: ${rating} of 7 · Outlined: 6 or 7`
}

function RatingScale({ rating }: { rating: number }) {
  return (
    <div className="mt-4">
      <div
        className="flex gap-1"
        role="img"
        aria-label={`Your rating: ${rating} of 7, on a scale from 0 to 7. Ratings of 6 or 7 are outlined.`}
      >
        {RATING_SCALE.map((n) => {
          const filled = n === rating
          const strong = n >= STRONG_RATING_MIN
          const tone = filled
            ? "border-transparent bg-primary text-brand-navy"
            : strong
              ? "border-brand-teal/60 bg-slate-700/40 text-slate-300"
              : "border-transparent bg-slate-700/40 text-slate-400"
          return (
            <div
              key={n}
              className={`flex h-7 flex-1 items-center justify-center rounded border text-xs font-semibold tabular-nums ${tone}`}
            >
              {n}
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-sm text-slate-300">{ratingCaption(rating)}</p>
    </div>
  )
}

function GapCard({ gap }: { gap: Gap }) {
  const isStrategy = gap.member_rating !== undefined && gap.peer_share !== undefined
  return (
    <div className="rounded-xl border border-slate-700/50 bg-brand-navy/60 p-5">
      <div className="flex items-start justify-between gap-3 mb-2">
        <h4 className="text-base font-semibold text-slate-100">{gap.dimension}</h4>
        <span
          title={SEVERITY_DEFINITION[gap.severity]}
          className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${SEVERITY_CHIP[gap.severity]}`}
        >
          {SEVERITY_LABEL[gap.severity]}
        </span>
      </div>
      {isStrategy ? (
        <>
          <div className="flex items-center gap-3">
            <span className="text-4xl font-bold tabular-nums text-slate-100">{gap.peer_share}%</span>
            <span className="text-sm leading-snug text-slate-300 text-pretty">
              of {gap.peer_label} rate this 6 or 7
            </span>
          </div>
          <RatingScale rating={gap.member_rating!} />
        </>
      ) : (
        <>
          <p className="text-sm text-slate-200 mb-2">{gap.user_position}</p>
          <p className="text-sm text-slate-300">{gap.peer_stat}</p>
        </>
      )}
      {gap.why_it_matters && <p className="mt-2 text-sm text-slate-400">{gap.why_it_matters}</p>}
      {gap.peer_base > 0 && (
        <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-500">
          Base: {gap.peer_base} {gap.peer_base === 1 ? "organization" : "organizations"} &middot; {gap.peer_label}
        </p>
      )}
    </div>
  )
}

function LockedCard({ preview, onUnlock }: { preview: { dimension: string; severity: Severity }; onUnlock: () => void }) {
  return (
    <button
      type="button"
      onClick={onUnlock}
      className="group relative w-full overflow-hidden rounded-xl border border-slate-700/50 bg-brand-navy/60 p-5 text-left"
      aria-label={`Unlock ${preview.dimension} gap with Premium`}
    >
      <div className="pointer-events-none select-none blur-sm">
        <div className="flex items-start justify-between gap-3 mb-2">
          <h4 className="text-base font-semibold text-slate-100">{preview.dimension}</h4>
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${SEVERITY_CHIP[preview.severity]}`}
          >
            {SEVERITY_LABEL[preview.severity]}
          </span>
        </div>
        <p className="text-sm text-slate-200 mb-2">Your position against peers on this dimension.</p>
        <p className="text-sm text-slate-300">Peer benchmark statistic with its base.</p>
      </div>
      <div className="absolute inset-0 flex items-center justify-center bg-brand-navy/40">
        <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-brand-navy-2/90 px-4 py-2 text-sm font-semibold text-primary shadow-lg transition-transform group-hover:scale-105">
          <LockIcon /> Unlock with Premium
        </span>
      </div>
    </button>
  )
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function buildPdf(data: GapBriefResponse) {
  const doc = new jsPDF({ unit: "pt", format: "a4" })
  const margin = 48
  const width = doc.internal.pageSize.getWidth() - margin * 2
  let y = margin

  const line = (text: string, size: number, color: [number, number, number], gap = 6, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal")
    doc.setFontSize(size)
    doc.setTextColor(color[0], color[1], color[2])
    const lines = doc.splitTextToSize(text, width) as string[]
    for (const l of lines) {
      if (y > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage()
        y = margin
      }
      doc.text(l, margin, y)
      y += size + gap
    }
  }

  const ratingScale = (rating: number) => {
    const h = 16
    const gapX = 3
    if (y + h > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage()
      y = margin
    }
    const segW = (width - gapX * (RATING_SCALE.length - 1)) / RATING_SCALE.length
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    RATING_SCALE.forEach((n, i) => {
      const x = margin + i * (segW + gapX)
      const filled = n === rating
      const strong = n >= STRONG_RATING_MIN
      if (filled) {
        doc.setFillColor(20, 110, 121)
        doc.roundedRect(x, y, segW, h, 2, 2, "F")
        doc.setTextColor(255, 255, 255)
      } else {
        doc.setFillColor(226, 232, 240)
        if (strong) {
          doc.setDrawColor(20, 184, 166)
          doc.setLineWidth(1)
          doc.roundedRect(x, y, segW, h, 2, 2, "FD")
        } else {
          doc.roundedRect(x, y, segW, h, 2, 2, "F")
        }
        doc.setTextColor(71, 85, 105)
      }
      doc.text(String(n), x + segW / 2, y + h / 2 + 3, { align: "center" })
    })
    y += h + 12
  }

  line("CBIQ Insights: Your Gaps, Explained", 18, [15, 23, 42], 10, true)
  const seg = data.segments
  if (seg) {
    const parts = [seg.industry_group, seg.region_group, seg.size_band].filter(Boolean)
    if (parts.length) line(parts.join("  •  "), 10, [100, 116, 139], 12)
  }
  line(`${data.totalGaps ?? data.gaps?.length ?? 0} gaps identified against ${data.peerLabel ?? "your peer set"}`, 11, [51, 65, 85], 16, true)

  line("Gap map", 13, [15, 23, 42], 8, true)
  for (const g of data.gaps ?? []) {
    line(`${SEVERITY_LABEL[g.severity]}: ${g.dimension}`, 11, [15, 23, 42], 5, true)
    if (g.member_rating !== undefined && g.peer_share !== undefined) {
      line(`${g.peer_share}% of ${g.peer_label} rate this 6 or 7`, 12, [15, 23, 42], 5, true)
      ratingScale(g.member_rating)
      line(ratingCaption(g.member_rating), 10, [30, 41, 59], 4)
    } else {
      line(g.user_position, 10, [30, 41, 59], 4)
      line(g.peer_stat, 10, [51, 65, 85], 4)
    }
    if (g.why_it_matters) line(g.why_it_matters, 10, [51, 65, 85], 4)
    if (g.peer_base > 0) line(`Base: ${g.peer_base} organizations · ${g.peer_label}`, 8.5, [100, 116, 139], 10)
    y += 4
  }

  line(peerDataLine(data.generatedAt), 8.5, [100, 116, 139], 6)

  if (SHOW_GAP_BRIEF && data.brief) {
    y += 12
    line(BRIEF_HEADING, 13, [15, 23, 42], 6, true)
    line(AI_BRIEF_DISCLOSURE, 8.5, [100, 116, 139], 10)
    line(data.brief.headline, 10.5, [30, 41, 59], 10)
    for (const s of data.brief.steps) {
      line(s.gap, 10.5, [15, 23, 42], 4, true)
      line(s.next_step, 10, [30, 41, 59], 10)
    }
    const more = moreGapsLine(data.brief.moreGaps)
    if (more) line(more, 10, [51, 65, 85], 10)
  }
  doc.save("cbiq-gap-brief.pdf")
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-6 w-64 rounded bg-slate-700/40" />
      <div className="h-24 rounded-xl bg-slate-700/30" />
      <div className="h-24 rounded-xl bg-slate-700/30" />
    </div>
  )
}

export const LOCKED_GAPS_DESCRIPTION = SHOW_GAP_BRIEF
  ? "Your own answers compared with leaders like you, question by question, with severity ratings and an AI-written brief."
  : "Your own answers compared with leaders like you, question by question, with severity ratings."

export function ResultsPendingNotice({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel
  return (
    <div className="text-center py-6" role="status">
      <Heading className="text-xl font-bold text-slate-100 mb-2">Your results are on their way</Heading>
      <p className="text-slate-400 max-w-xl mx-auto">
        Your survey answers are being reviewed by our team before they join the benchmark. Your score and gap analysis
        will appear here once that is done, and we will email you when they are ready, usually within one working day.
      </p>
    </div>
  )
}

export function GapAnalysisPanel({
  suppressEmptyState = false,
  locked = false,
  surveyCompleted = false,
}: { suppressEmptyState?: boolean; locked?: boolean; surveyCompleted?: boolean } = {}) {
  // Free tier never mounts the fetching panel, so the gap APIs are not called.
  if (locked) return <LockedPanel title="Your Gaps, Explained" description={LOCKED_GAPS_DESCRIPTION} />
  return <GapAnalysisPanelContent suppressEmptyState={suppressEmptyState} surveyCompleted={surveyCompleted} />
}

function GapAnalysisPanelContent({
  suppressEmptyState,
  surveyCompleted,
}: {
  suppressEmptyState: boolean
  surveyCompleted: boolean
}) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<GapBriefResponse>(GAP_BRIEF_URL, fetcher, {
    revalidateOnFocus: false,
  })
  const [tracked, setTracked] = useState(false)

  const handleUnlock = () => {
    if (!tracked) {
      track("gap_upsell_click", { tier: data?.tier ?? "unknown", totalGaps: data?.totalGaps ?? 0 })
      setTracked(true)
    }
  }

  const shell = (children: React.ReactNode) => (
    <section
      aria-label="Your gaps, explained"
      className="rounded-2xl border border-primary/30 bg-brand-navy-2/95 backdrop-blur p-6 md:p-8 mb-12"
    >
      {children}
    </section>
  )

  if (isLoading) return shell(<Skeleton />)

  // The route reports a get_my_workforce_response failure as hasResponse:false with engineReady:false.
  const loadFailed = !!error || !data || (!data.hasResponse && data.engineReady === false)
  if (loadFailed) {
    return shell(
      <div className="text-center py-6" role="alert">
        <h2 className="text-xl font-bold text-slate-100 mb-2 inline-flex items-center gap-2">
          Your Gaps, Explained
          <PremiumInfo id="gapsPanel" />
        </h2>
        <p className="text-slate-400 max-w-xl mx-auto mb-5">
          {"We couldn't load your answers just now. Refresh to retry."}
        </p>
        <button
          type="button"
          onClick={() => mutate()}
          disabled={isValidating}
          className="inline-flex items-center rounded-lg border border-primary/40 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-60"
        >
          {isValidating ? "Retrying…" : "Retry"}
        </button>
      </div>,
    )
  }

  if (data.peerFailed) {
    return shell(
      <div className="text-center py-6" role="status">
        <h2 className="text-xl font-bold text-slate-100 mb-2 inline-flex items-center gap-2">
          Your Gaps, Explained
          <PremiumInfo id="gapsPanel" />
        </h2>
        <p className="text-slate-400 max-w-xl mx-auto">We could not load your peer comparison. Please refresh the page.</p>
      </div>,
    )
  }

  if (!data.hasResponse) {
    if (surveyCompleted) {
      return shell(
        <div>
          <h2 className="text-xl font-bold text-slate-100 mb-2 text-center flex items-center justify-center gap-2">
            Your Gaps, Explained
            <PremiumInfo id="gapsPanel" />
          </h2>
          <p className="text-slate-400 max-w-xl mx-auto text-center" role="status">
            Your gap analysis will appear here with your score, once your survey answers have been reviewed.
          </p>
        </div>,
      )
    }
    if (suppressEmptyState) return null
    return shell(
      <div className="text-center py-6">
        <h2 className="text-xl font-bold text-slate-100 mb-2 inline-flex items-center gap-2">
          Your Gaps, Explained
          <PremiumInfo id="gapsPanel" />
        </h2>
        <p className="text-slate-400 max-w-xl mx-auto mb-5">
          Complete the benchmark to unlock your gap analysis across every dimension.
        </p>
        <a
          href="https://www.cbiq.ai/survey"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90"
        >
          Complete the benchmark
        </a>
        <p className="text-slate-500 text-sm max-w-xl mx-auto mt-3">
          Around 15 minutes. Unlocks your full gap analysis across every dimension of the benchmark.
        </p>
        <p className="text-slate-600 text-xs max-w-xl mx-auto mt-4">
          Attended a GME event this year? Sign in with your registration email and your access may already be linked.
        </p>
      </div>,
    )
  }

  const gaps = data.gaps ?? []
  const locked = data.lockedPreviews ?? []
  const total = data.totalGaps ?? gaps.length

  const answered = data.answeredQuestions
  const trackedQs = data.trackedQuestions
  const isPartial =
    typeof answered === "number" && typeof trackedQs === "number" && trackedQs > 0 && answered * 2 < trackedQs

  const coverageLine = isPartial ? (
    <p className="text-sm text-slate-500 mt-1">
      Based on the {answered} of {trackedQs} benchmark questions you&apos;ve answered so far.
    </p>
  ) : null

  const unlockFullCard = isPartial ? (
    <div className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
      <p className="text-slate-100 font-semibold mb-1">Unlock your full gap analysis</p>
      <p className="text-sm text-slate-400 max-w-xl mx-auto mb-4">
        The full benchmark survey covers all {trackedQs} dimensions, takes about 15 minutes, and your complete gap picture
        appears here.
      </p>
      <a
        href="https://www.cbiq.ai/survey"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90"
      >
        Complete the benchmark
      </a>
    </div>
  ) : null

  if (!total) {
    return shell(
      <div>
        <h2 className="text-xl font-bold text-slate-100 mb-1 inline-flex items-center gap-2">
          Your Gaps, Explained
          <PremiumInfo id="gapsPanel" />
        </h2>
        {coverageLine}
        {isPartial ? (
          <p className="text-slate-400 mt-2">
            No gaps surfaced on the questions you&apos;ve answered so far, but this is a partial picture.
          </p>
        ) : (
          <p className="text-slate-400">
            No material gaps surfaced against your peer set on the dimensions we track.
          </p>
        )}
        {unlockFullCard}
      </div>,
    )
  }

  return shell(
    <div>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Your Gaps, Explained
            <PremiumInfo id="gapsPanel" />
          </h2>
          <p className="text-slate-400 mt-1">
            {total} {total === 1 ? "gap" : "gaps"} identified against{" "}
            <span className="font-medium text-slate-200">{data.peerLabel}</span>
          </p>
          {coverageLine}
        </div>
        {data.entitled && (
          <button
            type="button"
            onClick={() => buildPdf(data)}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 sm:self-auto"
          >
            <DownloadIcon /> Export PDF
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {gaps.map((g) => (
          <GapCard key={g.id} gap={g} />
        ))}
        {locked.map((p, i) => (
          <LockedCard key={`locked-${i}`} preview={p} onUnlock={handleUnlock} />
        ))}
      </div>
      <p className="mt-3 text-[11px] text-slate-500">{peerDataLine(data.generatedAt)}</p>

      {!data.entitled && locked.length > 0 && (
        <div className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
          <p className="text-slate-200 font-medium mb-3">
            {SHOW_GAP_BRIEF ? "Unlock your full gap map and CBIQ Brief with Premium." : "Unlock your full gap map with Premium."}
          </p>
          <Link
            href="/pricing"
            onClick={handleUnlock}
            className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90"
          >
            Upgrade to Premium
          </Link>
        </div>
      )}

      {SHOW_GAP_BRIEF && data.entitled && data.brief && <BriefSection brief={data.brief} />}

      {SHOW_GAP_BRIEF && data.entitled && !data.brief && data.briefFailed && (
        <p className="rounded-xl border border-slate-700/50 bg-brand-navy/60 px-5 py-4 mt-6 text-sm text-slate-400">
          Your written brief is temporarily unavailable; your gap analysis is current.
        </p>
      )}

      {unlockFullCard}
    </div>,
  )
}

function BriefSection({ brief }: { brief: StructuredBrief }) {
  const more = moreGapsLine(brief.moreGaps)
  return (
    <section aria-labelledby="gap-brief-heading" className="mt-6 rounded-xl border border-primary/20 bg-brand-navy/60 p-5">
      <h3 id="gap-brief-heading" className="text-base font-semibold text-slate-100">
        {BRIEF_HEADING}
      </h3>
      <p className="mt-1 mb-4 text-[11px] text-slate-500">{AI_BRIEF_DISCLOSURE}</p>
      <p className="text-sm leading-relaxed text-slate-200 text-pretty">{brief.headline}</p>
      <ul className="mt-4 flex flex-col gap-3">
        {brief.steps.map((s) => (
          <li key={s.gap} className="text-sm leading-relaxed text-slate-300 text-pretty">
            <span className="font-semibold text-slate-100">{s.gap}</span> {s.next_step}
          </li>
        ))}
      </ul>
      {more && <p className="mt-4 text-sm text-slate-400">{more}</p>}
    </section>
  )
}

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}
