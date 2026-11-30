"use client"

import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react"
import type { KeyedMutator } from "swr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { Loader2, MessageSquareText } from "lucide-react"
import { PremiumBar } from "@/components/dashboard/premium-ui"
import { MMI_BANDS, mmiBand } from "@/lib/scoring"
import { cn } from "@/lib/utils"
import { normalizeResults, type PulseBoard, type PulseLive } from "./community-panel"
import { COMPONENTS, type MySummary } from "./your-score-panel"

const ASK_EXAMPLES = [
  "How many peers outsource tax?",
  "What technology do programs my size use?",
  "How are peers using AI?",
]

const SURVEY_HREF = "https://www.cbiq.ai/survey"
const CARD = "rounded-xl border border-slate-700/50 bg-brand-navy-2/40"
const LABEL = "text-[11px] font-semibold uppercase tracking-wider text-brand-teal"
const LINK = "text-xs font-medium text-primary hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-sm"

type OverviewTarget = "score" | "community"

function AskBox({ onAsk }: { onAsk: (question: string) => void }) {
  const [value, setValue] = useState("")

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const q = value.trim()
    if (!q) return
    onAsk(q)
    setValue("")
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
  }

  return (
    <section
      aria-labelledby="overview-ask-title"
      className="rounded-xl border border-primary/40 bg-brand-navy-2/80 p-5 shadow-[0_0_40px_-16px_rgb(var(--brand-teal-rgb)_/_0.5)]"
    >
      <h2 id="overview-ask-title" className="flex items-center gap-2 text-xl font-bold text-slate-100">
        <MessageSquareText className="h-5 w-5 text-primary" aria-hidden="true" />
        What do you need to know?
      </h2>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <label htmlFor="overview-ask-input" className="sr-only">
          Ask CBIQ a question
        </label>
        <input
          id="overview-ask-input"
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={1000}
          placeholder="Ask anything about Global Mobility programs"
          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-600/70 bg-brand-navy/60 px-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="h-11 shrink-0 rounded-lg bg-primary px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Ask
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {ASK_EXAMPLES.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onAsk(q)}
            className="rounded-full border border-primary/30 bg-brand-navy-3/60 px-3 py-1 text-xs text-slate-200 transition-colors hover:border-primary/60 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {q}
          </button>
        ))}
      </div>
    </section>
  )
}

function answersSoFar(count: number) {
  return `${count} ${count === 1 ? "answer" : "answers"} so far. Results appear once 10 leaders have answered.`
}

function WeeklyQuestion({
  live,
  onAnswer,
  communityAvailable,
  onSelectTab,
}: {
  live: PulseLive | null
  onAnswer: (id: string, option: string) => Promise<void>
  communityAvailable: boolean
  onSelectTab: (tab: OverviewTarget) => void
}) {
  const [pending, setPending] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const answer = async (id: string, option: string) => {
    setPending(option)
    setFailed(false)
    try {
      await onAnswer(id, option)
    } catch {
      setFailed(true)
    } finally {
      setPending(null)
    }
  }

  return (
    <section aria-labelledby="overview-week-label" className={cn(CARD, "p-4")}>
      <p id="overview-week-label" className={LABEL}>
        {"This week's question"}
      </p>
      {!live ? (
        <p className="mt-2 text-sm text-slate-300">
          No question this week.{" "}
          {communityAvailable ? (
            <button type="button" onClick={() => onSelectTab("community")} className={cn(LINK, "text-sm")}>
              Ask the community one.
            </button>
          ) : (
            "Ask the community one."
          )}
        </p>
      ) : (
        <>
          <h3 className="mt-1.5 text-base font-semibold leading-snug text-slate-100 text-pretty">{live.question}</h3>
          <div className="mt-3">
            {!live.my_answer ? (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {live.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      disabled={pending !== null}
                      onClick={() => answer(live.id, option)}
                      className="flex min-h-9 items-center justify-between gap-2 rounded-lg border border-slate-600/60 bg-brand-navy/40 px-3 py-1.5 text-left text-sm text-slate-200 transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
                    >
                      <span>{option}</span>
                      {pending === option && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-teal" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
                {failed && (
                  <p role="alert" className="mt-2 text-sm text-amber-300">
                    Your answer didn&apos;t go through. Please try again.
                  </p>
                )}
              </>
            ) : live.results ? (
              <>
                <ul className="flex flex-col gap-1.5">
                  {normalizeResults(live).map(({ option, pct }) => {
                    const mine = option === live.my_answer
                    return (
                      <li key={option}>
                        <div className="mb-0.5 flex items-baseline justify-between gap-3 text-xs">
                          <span className={mine ? "font-semibold text-slate-100" : "text-slate-300"}>
                            {option}
                            {mine && <span className="text-brand-teal"> (you)</span>}
                          </span>
                          <span
                            className={cn("tabular-nums", mine ? "font-semibold text-brand-teal" : "text-slate-400")}
                          >
                            {pct}%
                          </span>
                        </div>
                        <PremiumBar pct={pct} highlight={mine} />
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-2 text-xs text-slate-400">Base: {live.answer_count} leaders</p>
              </>
            ) : (
              <p className="text-sm text-slate-300" role="status">
                {answersSoFar(live.answer_count)}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function LeadersAsking({ items, onSelectTab }: { items: PulseLive[]; onSelectTab: (tab: OverviewTarget) => void }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="overview-leaders-title" className={cn(CARD, "p-4")}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="overview-leaders-title" className="text-sm font-semibold text-slate-100">
          What leaders are asking
        </h2>
        <button type="button" onClick={() => onSelectTab("community")} className={LINK}>
          See all
        </button>
      </div>
      <ul className="mt-2 divide-y divide-slate-700/50">
        {items.map((q) => (
          <li key={q.id}>
            <button
              type="button"
              onClick={() => onSelectTab("community")}
              className="flex w-full items-center gap-3 py-1.5 text-left text-sm text-slate-300 transition-colors hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
            >
              <span className="min-w-0 flex-1 truncate">{q.question}</span>
              <span className="shrink-0 text-xs tabular-nums text-slate-500">
                {q.answer_count} {q.answer_count === 1 ? "answer" : "answers"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ScoreCard({
  summary,
  loading,
  surveyCompleted,
  onSelectTab,
}: {
  summary: MySummary | null
  loading: boolean
  surveyCompleted: boolean
  onSelectTab: (tab: OverviewTarget) => void
}) {
  const shell = "rounded-xl border border-primary/20 bg-brand-navy-2/70 p-5 shadow-sm"

  if (loading || !summary) {
    return (
      <section aria-label="Your score" className={cn(shell, "flex items-center justify-center gap-2 text-sm text-slate-400")}>
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        Loading your score
      </section>
    )
  }

  const noLinkedScore = !summary.has_data || summary.my_score == null
  const resultsPending = surveyCompleted && noLinkedScore

  if (resultsPending) {
    return (
      <section aria-labelledby="overview-score-title" className={shell} role="status">
        <h2 id="overview-score-title" className="text-base font-bold text-slate-100">
          Your results are on their way
        </h2>
        <p className="mt-1.5 text-sm text-slate-400 text-pretty">
          We will email you when your score is ready, usually within one working day.
        </p>
      </section>
    )
  }

  if (noLinkedScore) {
    return (
      <section aria-labelledby="overview-score-title" className={shell}>
        <h2 id="overview-score-title" className="text-base font-bold text-slate-100">
          Get your score
        </h2>
        <p className="mt-1.5 text-sm text-slate-400 text-pretty">
          Complete the benchmark to see how your program compares.
        </p>
        <a
          href={SURVEY_HREF}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Start the benchmark
        </a>
      </section>
    )
  }

  const score = Math.round(summary.my_score as number)
  const band = mmiBand(score)
  const pillars = COMPONENTS.map(({ key, label }) => {
    const mine = summary[`my_${key}` as const]
    const peer = summary[`peer_${key}` as const]
    return { key, label, mine, peer }
  })
  const hasPeers = pillars.some((p) => p.peer != null)
  const biggestGap = pillars.reduce<{ label: string; gap: number } | null>((best, p) => {
    if (p.mine == null || p.peer == null) return best
    const gap = p.peer - p.mine
    return gap > 0 && (!best || gap > best.gap) ? { label: p.label, gap } : best
  }, null)

  return (
    <section
      aria-labelledby="overview-score-title"
      className="relative flex flex-1 flex-col overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-b from-brand-navy-2/90 to-brand-navy-2/50 p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <p id="overview-score-title" className={LABEL}>
          Your score
        </p>
        <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
          {band.name}
        </span>
      </div>

      <ScoreGauge score={score} />
      <BandScale score={score} current={band.name} />

      {summary.percentile != null && (
        <div className="mt-3 text-center">
          <p className="text-sm text-slate-300">
            Higher than <span className="font-bold text-brand-teal">{Math.round(summary.percentile)}%</span> of your
            peer group
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.peer_label ?? "Your peer group"} · Base: {summary.peer_base ?? "n/a"}
          </p>
        </div>
      )}

      <div className="mt-3 border-t border-slate-700/50 pt-3">
        <h3 className="text-xs font-semibold text-slate-200">How you compare</h3>
        <ul className="mt-2 flex flex-col gap-2">
          {pillars.map((p) => (
            <PillarRow key={p.key} label={p.label} mine={p.mine} peer={p.peer} />
          ))}
        </ul>
      </div>

      {hasPeers && (
        <p
          className={cn(
            "mt-3 rounded-md border px-3 py-1.5 text-xs",
            biggestGap
              ? "border-amber-400/30 bg-amber-400/10 text-amber-100"
              : "border-primary/25 bg-primary/10 text-slate-200",
          )}
        >
          {biggestGap ? (
            <>
              Your biggest gap: <span className="font-semibold">{biggestGap.label}</span>
            </>
          ) : (
            "You are at or above your peers on every pillar."
          )}
        </p>
      )}

      <div className="min-h-3 flex-1" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onSelectTab("score")}
        className="w-full rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        See full score
      </button>
    </section>
  )
}

function ScoreGauge({ score }: { score: number }) {
  const [filled, setFilled] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const size = 120
  const stroke = 10
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const ratio = Math.min(Math.max(score / 100, 0), 1)

  return (
    <div className="relative mx-auto mt-2 flex items-center justify-center" style={{ width: size, height: size }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgb(var(--brand-teal-rgb)/0.22)_0%,transparent_68%)]"
      />
      <svg width={size} height={size} className="relative -rotate-90" role="img" aria-label={`Score ${score} out of 100`}>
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
          strokeDashoffset={circumference * (1 - (filled ? ratio : 0))}
          className="text-primary transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold leading-none tabular-nums text-slate-100">{score}</span>
        <span className="mt-1 text-[11px] text-slate-400">/ 100</span>
      </div>
    </div>
  )
}

function BandScale({ score, current }: { score: number; current: string }) {
  const position = Math.min(Math.max(score, 0), 100)
  return (
    <div className="mt-3" role="img" aria-label={`Score ${score} of 100, ${current} band`}>
      <div className="relative">
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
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
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-navy-2 bg-slate-100 shadow"
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="mt-1 flex gap-0.5">
        {MMI_BANDS.map((b) => (
          <span
            key={b.name}
            style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
            className={cn(
              "min-w-0 truncate text-[10px]",
              b.name === current ? "font-semibold text-slate-100" : "text-slate-500",
            )}
          >
            {b.name}
          </span>
        ))}
      </div>
    </div>
  )
}

function PillarRow({ label, mine, peer }: { label: string; mine: number | null; peer: number | null }) {
  const clamp = (v: number) => Math.min(Math.max(v, 0), 100)
  const below = mine != null && peer != null && mine < peer
  const description = `${label}: you ${mine == null ? "n/a" : Math.round(mine)}${
    peer == null ? "" : `, peers ${Math.round(peer)}`
  }`

  return (
    <li aria-label={description}>
      <div className="flex items-baseline justify-between gap-3 text-xs" aria-hidden="true">
        <span className="min-w-0 truncate text-slate-300">{label}</span>
        <span className={cn("shrink-0 font-semibold tabular-nums", below ? "text-amber-300" : "text-slate-100")}>
          {mine == null ? "n/a" : Math.round(mine)}
        </span>
      </div>
      <div className="relative mt-1 h-1.5 rounded-full bg-slate-700/60" aria-hidden="true">
        <div
          className={cn("absolute inset-y-0 left-0 rounded-full", below ? "bg-amber-400" : "bg-primary")}
          style={{ width: `${clamp(mine ?? 0)}%` }}
        />
        {peer != null && (
          <span
            className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-slate-100"
            style={{ left: `${clamp(peer)}%` }}
          />
        )}
      </div>
    </li>
  )
}

export function OverviewPanel({
  board,
  communityAvailable,
  supabase,
  mutateBoard,
  summary,
  summaryLoading,
  surveyCompleted,
  onAsk,
  onSelectTab,
}: {
  board: PulseBoard | null | undefined
  communityAvailable: boolean
  supabase: SupabaseClient
  mutateBoard: KeyedMutator<PulseBoard | null>
  summary: MySummary | null
  summaryLoading: boolean
  surveyCompleted: boolean
  onAsk: (question: string) => void
  onSelectTab: (tab: OverviewTarget) => void
}) {
  // Keeps the question just answered on screen after the board refreshes,
  // instead of jumping to the next unanswered one.
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const live: PulseLive[] = communityAvailable && Array.isArray(board?.live) ? board.live : []
  const featured =
    (pinnedId ? live.find((q) => q.id === pinnedId) : undefined) ?? live.find((q) => !q.my_answer) ?? live[0] ?? null
  const others = live.filter((q) => q.id !== featured?.id).slice(0, 3)

  const answer = async (id: string, option: string) => {
    const { data, error } = await supabase.rpc("answer_pulse", { p_question_id: id, p_answer: option })
    const failed =
      Boolean(error) ||
      (data && typeof data === "object" && (("error" in data && data.error) || ("ok" in data && data.ok === false)))
    if (failed) throw new Error("answer_failed")
    setPinnedId(id)
    await mutateBoard()
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-col gap-4 lg:w-[62%]">
        <AskBox onAsk={onAsk} />
        <WeeklyQuestion
          key={featured?.id ?? "none"}
          live={featured}
          onAnswer={answer}
          communityAvailable={communityAvailable}
          onSelectTab={onSelectTab}
        />
        <LeadersAsking items={others} onSelectTab={onSelectTab} />
      </div>
      <div className="flex min-w-0 flex-col lg:flex-1 lg:self-stretch">
        <ScoreCard
          summary={summary}
          loading={summaryLoading}
          surveyCompleted={surveyCompleted}
          onSelectTab={onSelectTab}
        />
      </div>
    </div>
  )
}
