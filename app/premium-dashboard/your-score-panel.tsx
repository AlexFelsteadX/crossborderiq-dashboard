"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Loader2,
  Lock,
  MessageSquareText,
  SlidersHorizontal,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react"
import { LockedPanel, UNLOCK_HREF } from "@/components/dashboard/locked-panel"
import { InfoExplainer } from "@/components/dashboard/info-explainer"
import { MMI_BANDS, mmiBand } from "@/lib/scoring"
import { PREMIUM_EXPLAINERS } from "@/lib/premium-explainers"
import { GapAnalysisPanel, ResultsPendingNotice } from "./gap-analysis-panel"
import { BenchmarkStepper } from "./benchmark-stepper"

export interface MySummary {
  has_data: boolean
  my_score: number | null
  my_strategy: number | null
  my_alignment: number | null
  my_future: number | null
  my_techai: number | null
  peer_label: string | null
  peer_base: number | null
  peer_score: number | null
  peer_strategy: number | null
  peer_alignment: number | null
  peer_future: number | null
  peer_techai: number | null
  market_base: number | null
  market_score: number | null
  percentile: number | null
}

type ComponentKey = "strategy" | "alignment" | "future" | "techai"

export const COMPONENTS: { key: ComponentKey; label: string; explainer: string }[] = [
  {
    key: "strategy",
    label: "Defined strategy",
    explainer: "Full points when you rate ‘we have a defined Global Mobility strategy’ 6 or 7 out of 7.",
  },
  {
    key: "alignment",
    label: "Aligned to business",
    explainer: "Full points when you rate alignment to the broader organization 6 or 7 out of 7.",
  },
  {
    key: "future",
    label: "Future readiness",
    explainer: "Full points when you rate ‘scope and complexity will grow’ 6 or 7 out of 7.",
  },
  {
    key: "techai",
    label: "Technology & AI",
    explainer: "Half for running AI in production or piloting; half for a dedicated or partial technology platform.",
  },
]

const SHORT_LABELS: Record<ComponentKey, string> = {
  strategy: "Defined strategy",
  alignment: "Aligned",
  future: "Future",
  techai: "Tech & AI",
}

const COMPONENTS_OPEN_KEY = "premium:score-components-open"

const POINTS_PER_COMPONENT = 25

const round = (n: number | null | undefined) => (n == null ? null : Math.round(n))
const show = (n: number | null | undefined) => (n == null ? "—" : String(Math.round(n)))
// Each component is a quarter of the 0–100 total, so its 0–100 score maps to 0–25 points.
const toPoints = (n: number | null | undefined) => (n == null ? null : Math.round(n / 4))

function useCountUp(target: number | null, enabled: boolean, durationMs = 1000) {
  const [current, setCurrent] = useState<number | null>(enabled ? 0 : target)

  useEffect(() => {
    if (!enabled || target == null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCurrent(target)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setCurrent(target * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, enabled, durationMs])

  return current
}

function ScoreRing({
  value,
  label,
  animate = false,
  showLabel = true,
}: {
  value: number | null
  label: string
  animate?: boolean
  showLabel?: boolean
}) {
  const displayed = useCountUp(value, animate)
  const size = 168
  const stroke = 12
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const ratio = Math.min(Math.max((displayed ?? 0) / 100, 0), 1)

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        className="-rotate-90"
        role="img"
        aria-label={`${label}: ${show(value)} out of 100`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-700/60"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={animate ? "text-primary" : "text-primary transition-[stroke-dashoffset] duration-700"}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-4xl font-bold text-slate-100 tabular-nums">{show(displayed)}</span>
        <span className="text-[11px] text-slate-400 leading-tight mt-0.5">out of 100</span>
        {showLabel && <span className="text-[11px] text-slate-300 leading-tight mt-1 line-clamp-2">{label}</span>}
      </div>
    </div>
  )
}

function HeroCard({
  s,
  justScored,
  onSubmitted,
  isFree,
}: {
  s: MySummary
  justScored: boolean
  onSubmitted: () => Promise<void>
  isFree: boolean
}) {
  const [stepperOpen, setStepperOpen] = useState(false)
  const [ctaHidden, setCtaHidden] = useState(false)
  const peerLabel = s.peer_label ?? "Your peer group"
  const myScore = round(s.my_score)

  if (!s.has_data || myScore == null) {
    const ringValue = s.peer_score ?? s.market_score
    const ringLabel = s.peer_score != null ? peerLabel : "The market"
    const surveyLine = (
      <p className="text-slate-500 text-sm max-w-xl mt-3">
        {"Prefer the "}
        <a
          href="https://www.cbiq.ai/survey"
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-300 underline underline-offset-2 hover:text-slate-100"
        >
          full benchmark survey
        </a>
        {"? It takes about 15 minutes."}
      </p>
    )

    if (stepperOpen && !ctaHidden) {
      return (
        <section className="rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 md:p-8 mb-8 shadow-sm">
          <h2 className="text-xl font-bold text-slate-100 mb-4">Get your score</h2>
          <BenchmarkStepper
            onCancel={() => setStepperOpen(false)}
            onSubmitted={onSubmitted}
            onVendorBlocked={() => {
              setCtaHidden(true)
              setStepperOpen(false)
            }}
          />
          <div className="mt-6 pt-4 border-t border-slate-700/50">{surveyLine}</div>
        </section>
      )
    }

    return (
      <section className="rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 md:p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
          <ScoreRing key="reference" value={ringValue} label={ringLabel} />
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-xl font-bold text-slate-100 mb-2">Your Program Score</h2>
            <p className="text-slate-400 max-w-xl mb-5">
              Complete the benchmark to unlock your gap analysis across every dimension.
            </p>
            {!ctaHidden && (
              <>
                <button
                  type="button"
                  onClick={() => setStepperOpen(true)}
                  className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90"
                >
                  Get your score in 2 minutes
                </button>
                {surveyLine}
              </>
            )}
            <p className="text-slate-600 text-xs max-w-xl mt-4">
              Attended a GME event this year? Sign in with your registration email and your access may already be linked.
            </p>
          </div>
        </div>
        <SourceLine s={s} isFree={isFree} />
      </section>
    )
  }

  const band = mmiBand(myScore)
  const bandIndex = MMI_BANDS.findIndex((b) => b.name === band.name)
  const nextBand = bandIndex < MMI_BANDS.length - 1 ? MMI_BANDS[bandIndex + 1] : null
  const pointsToNext = nextBand ? nextBand.min - myScore : null
  const topShare = s.percentile != null ? Math.max(1, Math.round(100 - s.percentile)) : null

  return (
    <section className="rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 md:p-8 mb-8 shadow-sm">
      <div className="flex flex-col md:flex-row items-center md:items-stretch gap-6 md:gap-10">
        <div className="flex flex-col items-center gap-3 shrink-0">
          <ScoreRing key="mine" value={myScore} label="Your program" animate={justScored} showLabel={false} />
          <span className="inline-flex items-center text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/25">
            {band.name}
          </span>
        </div>
        <div className="flex-1 min-w-0 w-full flex flex-col gap-5">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <h2 className="text-xl font-bold text-slate-100">Your Program Score</h2>
            <InfoExplainer label={PREMIUM_EXPLAINERS.mmiBlock.title}>{PREMIUM_EXPLAINERS.mmiBlock.body}</InfoExplainer>
          </div>
          <BandLadder score={myScore} animate={justScored} />
          <dl className="grid grid-cols-3 gap-4">
            <div className="min-w-0">
              <dt className="text-xs text-slate-400">You</dt>
              <dd className="text-3xl font-bold text-primary tabular-nums">{myScore}</dd>
            </div>
            {isFree ? (
              <div className="min-w-0">
                <dt className="sr-only">Peers</dt>
                <dd>
                  <LockedPanel variant="compact" title="Peers · locked" />
                </dd>
              </div>
            ) : (
              <div className="min-w-0">
                <dt className="text-xs text-slate-400">Peers</dt>
                <dd className="text-2xl font-semibold text-slate-200 tabular-nums">{show(s.peer_score)}</dd>
                <dd className="text-[11px] text-slate-500 truncate" title={peerLabel}>
                  {peerLabel}
                </dd>
              </div>
            )}
            <div className="min-w-0">
              <dt className="text-xs text-slate-400">Market</dt>
              <dd className="text-2xl font-semibold text-slate-200 tabular-nums">{show(s.market_score)}</dd>
            </div>
          </dl>
          {(isFree || topShare != null || (nextBand && pointsToNext != null)) && (
            <div className="flex flex-wrap justify-center md:justify-start gap-2">
              {isFree ? (
                <Link
                  href={UNLOCK_HREF}
                  aria-label="Top ?% of peers, locked. Unlock full access"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-200 bg-slate-700/50 px-3 py-1 rounded-full border border-slate-600/60 transition-colors hover:border-primary/50 hover:text-slate-100"
                >
                  {"Top ?% of peers"}
                  <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                </Link>
              ) : topShare != null && (
                <span className="inline-flex items-center text-xs font-medium text-slate-200 bg-slate-700/50 px-3 py-1 rounded-full border border-slate-600/60">
                  {`Top ${topShare}% of peers`}
                </span>
              )}
              {nextBand && pointsToNext != null && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-200 bg-slate-700/50 px-3 py-1 rounded-full border border-slate-600/60">
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {`${pointsToNext} ${pointsToNext === 1 ? "point" : "points"} to ${nextBand.name}`}
                </span>
              )}
            </div>
          )}
          {justScored && (
            <p className="text-sm text-slate-300" role="status">
              {"You’re on the benchmark. Your answers are anonymized, and your organization is never named."}
            </p>
          )}
        </div>
      </div>
      <SourceLine s={s} isFree={isFree} />
    </section>
  )
}

function BandLadder({ score, animate }: { score: number; animate: boolean }) {
  const displayed = useCountUp(score, animate) ?? score
  const current = mmiBand(score).name
  const position = Math.min(Math.max(displayed, 0), 100)

  return (
    <div className="w-full" role="img" aria-label={`Score ${score} of 100, ${current} band`}>
      <div className="relative">
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {MMI_BANDS.map((b) => (
            <div
              key={b.name}
              style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
              className={b.name === current ? "bg-primary/80" : "bg-slate-600/50"}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-navy-2 bg-slate-100 shadow"
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="mt-2 flex gap-0.5">
        {MMI_BANDS.map((b) => (
          <span
            key={b.name}
            style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
            className={`min-w-0 truncate text-[11px] ${b.name === current ? "font-semibold text-slate-100" : "text-slate-500"}`}
          >
            {b.name}
          </span>
        ))}
      </div>
    </div>
  )
}

function SourceLine({ s, isFree = false }: { s: MySummary; isFree?: boolean }) {
  return (
    <p className="text-[11px] text-slate-500 mt-6 pt-4 border-t border-slate-700/50">
      {isFree
        ? `${s.market_base ?? "—"} organizations in the benchmark`
        : `${s.peer_base ?? "—"} organizations in your peer group · ${s.market_base ?? "—"} in the benchmark`}
    </p>
  )
}

function componentRows(s: MySummary) {
  const hasMine = s.has_data && s.my_score != null
  const rows = COMPONENTS.map(({ key, label, explainer }) => {
    const peer = s[`peer_${key}` as const]
    const mine = s[`my_${key}` as const]
    const gap = hasMine && peer != null && mine != null ? peer - mine : null
    return { key, label, explainer, peer, mine, gap }
  })
  const maxGap = rows.reduce((m, r) => (r.gap != null && r.gap > m ? r.gap : m), 0)
  const amberKey = maxGap > 0 ? rows.find((r) => r.gap === maxGap)?.key : undefined
  return { hasMine, rows, amberKey }
}

function ScoreComponentsSection({ s, isFree }: { s: MySummary; isFree: boolean }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    try {
      if (sessionStorage.getItem(COMPONENTS_OPEN_KEY) === "1") setOpen(true)
    } catch {}
  }, [])

  function toggle() {
    setOpen((prev) => {
      const next = !prev
      try {
        sessionStorage.setItem(COMPONENTS_OPEN_KEY, next ? "1" : "0")
      } catch {}
      return next
    })
  }

  const { hasMine, rows, amberKey } = componentRows(s)
  const amberLabel = amberKey ? COMPONENTS.find((c) => c.key === amberKey)?.label : undefined
  const peerLabel = s.peer_label ?? "Your peer group"

  return (
    <section aria-labelledby="your-score-components" className="mb-16">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="your-score-components-body"
        className="w-full flex items-start justify-between gap-4 text-left pb-3 border-b border-slate-700/60 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
      >
        <div className="min-w-0 flex flex-col gap-2">
          <h2 id="your-score-components" className="text-xl font-bold text-slate-100">
            What builds your score
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {rows.map((r) => {
              const pts = toPoints(r.mine)
              const full = pts != null && pts >= POINTS_PER_COMPONENT
              return (
                <span
                  key={r.key}
                  className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${
                    !hasMine || pts == null
                      ? "text-slate-400 bg-slate-700/30 border-slate-600/50"
                      : full
                        ? "text-emerald-300 bg-emerald-400/10 border-emerald-400/30"
                        : "text-amber-300 bg-amber-400/10 border-amber-400/30"
                  }`}
                >
                  {SHORT_LABELS[r.key]}
                  <span className="font-semibold tabular-nums">{hasMine && pts != null ? pts : "—"}</span>
                </span>
              )
            })}
            {amberLabel && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 ml-1">
                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                {`Your biggest opportunity: ${amberLabel}`}
              </span>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-5 h-5 mt-1 shrink-0 text-slate-400 motion-safe:transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
        <span className="sr-only">{open ? "Collapse" : "Expand"}</span>
      </button>
      {open && (
        <div id="your-score-components-body" className="pt-4">
          {!isFree && <p className="text-[11px] text-slate-500 leading-snug mb-3">{peerLabel}</p>}
          <ComponentTiles s={s} isFree={isFree} />
        </div>
      )}
    </section>
  )
}

function ComponentTiles({ s, isFree }: { s: MySummary; isFree: boolean }) {
  const { hasMine, rows, amberKey } = componentRows(s)

  const [barsReady, setBarsReady] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setBarsReady(true))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 auto-rows-fr">
        {rows.map((r) => {
          const amber = r.key === amberKey
          const myPoints = toPoints(r.mine) ?? 0
          const peerPoints = isFree ? null : toPoints(r.peer)
          const full = myPoints >= POINTS_PER_COMPONENT
          const pct = (v: number) => `${Math.min(100, Math.max(0, (v / POINTS_PER_COMPONENT) * 100))}%`
          const badgeTitle = !hasMine
            ? undefined
            : full
              ? `You: ${POINTS_PER_COMPONENT} of ${POINTS_PER_COMPONENT} points`
              : myPoints === 0
                ? `You: 0 of ${POINTS_PER_COMPONENT} — points available here`
                : `You: ${myPoints} of ${POINTS_PER_COMPONENT}`
          return (
            <div
              key={r.key}
              className={`h-full rounded-xl border p-5 flex flex-col gap-4 ${
                amber ? "border-amber-400/60 bg-amber-400/10" : "border-slate-700/50 bg-brand-navy-2/60"
              }`}
            >
              {amber && (
                <span className="self-start inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border border-amber-400/40 bg-amber-400/15 text-amber-300">
                  <ArrowUp className="w-3 h-3" aria-hidden="true" />
                  Biggest points opportunity
                </span>
              )}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-100">{r.label}</h3>
                  <InfoExplainer label={`How ${r.label} is scored`}>{r.explainer}</InfoExplainer>
                </div>
                <span
                  title={badgeTitle}
                  className={`shrink-0 inline-flex items-center text-xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full border ${
                    !hasMine
                      ? "text-slate-400 bg-slate-700/30 border-slate-600/50"
                      : full
                        ? "text-emerald-300 bg-emerald-400/10 border-emerald-400/30"
                        : "text-amber-300 bg-amber-400/10 border-amber-400/30"
                  }`}
                >
                  {hasMine ? `${myPoints}/${POINTS_PER_COMPONENT}` : `—/${POINTS_PER_COMPONENT}`}
                </span>
              </div>
              <div className="mt-auto">
                <div
                  className="relative h-2.5 rounded-full bg-slate-700/60"
                  role="img"
                  aria-label={`${hasMine ? `You: ${myPoints}` : "You: not on file"} of ${POINTS_PER_COMPONENT}${
                    isFree ? "" : `; peers average ${peerPoints ?? "—"}`
                  }`}
                >
                  {hasMine && (
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out ${
                        full ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                      style={{ width: barsReady ? pct(myPoints) : "0%" }}
                    />
                  )}
                  {peerPoints != null && (
                    <div
                      className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-slate-100"
                      style={{ left: pct(peerPoints) }}
                      aria-hidden="true"
                    />
                  )}
                </div>
                {isFree ? (
                  <p className="inline-flex items-center gap-1 text-xs text-slate-500 mt-3">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Peer comparison locked
                  </p>
                ) : (
                  <>
                    <div className="relative h-4 mt-1" aria-hidden="true">
                      {peerPoints != null && (
                        <span
                          className="absolute top-0 text-[10px] text-slate-400 whitespace-nowrap -translate-x-1/2"
                          style={{ left: `clamp(1.5rem, ${pct(peerPoints)}, calc(100% - 1.5rem))` }}
                        >
                          {`Peers: ${peerPoints}`}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-2">{`Peers average ${peerPoints ?? "—"}`}</p>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
  )
}

export type ExploreTarget = "trends" | "explore" | "ask" | "community"

const EXPLORE_LINKS: { id: ExploreTarget; label: string; description: string; icon: LucideIcon }[] = [
  { id: "trends", label: "Trends", description: "See how the market has moved year on year.", icon: TrendingUp },
  {
    id: "explore",
    label: "Explore the Benchmark",
    description: "Filter by region, industry, company size, assignee population size and technology status.",
    icon: SlidersHorizontal,
  },
  {
    id: "ask",
    label: "Ask CBIQ",
    description: "Ask a question and get an answer from the benchmark data.",
    icon: MessageSquareText,
  },
  {
    id: "community",
    label: "Community",
    description: "See what other leaders are asking and add your answer.",
    icon: Users,
  },
]

function ExploreWhileYouWait({
  targets,
  onExplore,
}: {
  targets: ExploreTarget[]
  onExplore: (target: ExploreTarget) => void
}) {
  const links = EXPLORE_LINKS.filter((l) => targets.includes(l.id))
  if (links.length === 0) return null
  return (
    <div className="mt-8 border-t border-primary/20 pt-8">
      <h3 className="text-xl font-bold text-slate-100 mb-1">Explore while you wait</h3>
      <p className="text-sm text-slate-400 mb-5">Your Premium access is already active. Here is what you can use now.</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {links.map((l) => {
          const Icon = l.icon
          return (
            <li key={l.id} className="flex">
              <button
                type="button"
                onClick={() => onExplore(l.id)}
                className="group flex w-full flex-col rounded-xl border border-primary/30 bg-primary/[0.06] p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/10 hover:shadow-lg hover:shadow-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary transition-colors group-hover:bg-primary/25">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold text-slate-100">{l.label}</span>
                <span className="mt-1 text-sm leading-relaxed text-slate-400">{l.description}</span>
                <span className="mt-auto flex items-center justify-end gap-1 pt-4 text-sm font-medium text-primary">
                  Open
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function YourScorePanel({
  summary,
  loading,
  onRefresh,
  isFree = false,
  surveyCompleted = false,
  exploreTargets = [],
  onExplore,
}: {
  summary: MySummary | null
  loading: boolean
  onRefresh: () => Promise<unknown>
  isFree?: boolean
  surveyCompleted?: boolean
  exploreTargets?: ExploreTarget[]
  onExplore?: (target: ExploreTarget) => void
}) {
  const [justScored, setJustScored] = useState(false)

  async function handleSubmitted() {
    // Set before the re-fetch so the first render with the new score already animates from 0.
    setJustScored(true)
    await onRefresh()
  }

  if (loading || !summary) {
    return (
      <div className="rounded-xl border border-primary/15 bg-brand-navy-2/40 p-10 mb-8 flex items-center justify-center gap-2 text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Loading your score…
      </div>
    )
  }

  const noLinkedScore = !summary.has_data || summary.my_score == null
  const resultsPending = surveyCompleted && noLinkedScore

  return (
    <>
      {resultsPending ? (
        <section className="rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 md:p-8 mb-8 shadow-sm">
          <ResultsPendingNotice />
          {onExplore && <ExploreWhileYouWait targets={exploreTargets} onExplore={onExplore} />}
          <SourceLine s={summary} isFree={isFree} />
        </section>
      ) : (
        <HeroCard s={summary} justScored={justScored} onSubmitted={handleSubmitted} isFree={isFree} />
      )}
      <GapAnalysisPanel suppressEmptyState={noLinkedScore} locked={isFree} surveyCompleted={surveyCompleted} />
      <ScoreComponentsSection s={summary} isFree={isFree} />
    </>
  )
}
