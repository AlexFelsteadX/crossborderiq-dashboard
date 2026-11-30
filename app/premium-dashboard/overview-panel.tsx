"use client"

import { Fragment, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import type { KeyedMutator } from "swr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ArrowRight, Loader2 } from "lucide-react"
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

// Three type sizes on this tab, plus the score numeral.
const TEXT_LG = "text-[30px] leading-[1.2] font-semibold tracking-tight"
const TEXT_MD = "text-xl leading-snug font-semibold tracking-tight"
const TEXT_SM = "text-sm leading-6"

const BODY = "text-slate-100"
const MUTED = "text-slate-400"
const HAIRLINE = "border-slate-700/60"
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70 rounded-sm"
const LINK = cn(TEXT_SM, "text-brand-teal underline-offset-4 hover:underline", FOCUS)

type OverviewTarget = "score" | "community"

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function AskBox({ onAsk }: { onAsk: (question: string) => void }) {
  const [value, setValue] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const q = value.trim()
    if (!q) {
      inputRef.current?.focus()
      return
    }
    onAsk(q)
    setValue("")
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
  }

  return (
    <section aria-labelledby="overview-ask-title" className="flex flex-col">
      <h2 id="overview-ask-title" className={cn(TEXT_LG, BODY, "text-balance")}>
        What do you need to know?
      </h2>
      <p className={cn(TEXT_SM, MUTED, "mt-2")}>Ask the benchmark. If the data cannot answer, your peers can.</p>
      <form onSubmit={submit} className="relative mt-4">
        <label htmlFor="overview-ask-input" className="sr-only">
          Ask CBIQ a question
        </label>
        <input
          id="overview-ask-input"
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={1000}
          placeholder="Ask anything about Global Mobility programs"
          className={cn(
            TEXT_SM,
            "h-14 w-full rounded-lg bg-slate-100 pl-4 pr-24 text-brand-navy placeholder:text-slate-500",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy",
          )}
        />
        <button
          type="submit"
          className={cn(
            TEXT_SM,
            "absolute inset-y-2 right-2 rounded-md bg-brand-teal px-4 font-semibold text-brand-navy opacity-100 transition-colors hover:bg-brand-teal/90",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy",
          )}
        >
          Ask
        </button>
      </form>
      <p className={cn(TEXT_SM, MUTED, "mt-2")}>
        <span>Try: </span>
        {ASK_EXAMPLES.map((q, i) => (
          <Fragment key={q}>
            {i > 0 && <span aria-hidden="true">{" · "}</span>}
            <button
              type="button"
              onClick={() => onAsk(q)}
              className={cn("text-slate-100 underline decoration-slate-500 underline-offset-4 hover:decoration-brand-teal hover:text-brand-teal", FOCUS)}
            >
              {q}
            </button>
          </Fragment>
        ))}
      </p>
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
    <section aria-labelledby="overview-week-label" className="flex flex-col">
      <p id="overview-week-label" className={cn(TEXT_SM, MUTED)}>
        {"This week's question"}
      </p>
      {!live ? (
        <p className={cn(TEXT_SM, BODY, "mt-2")}>
          No question this week.{" "}
          {communityAvailable ? (
            <button type="button" onClick={() => onSelectTab("community")} className={LINK}>
              Ask the community one.
            </button>
          ) : (
            "Ask the community one."
          )}
        </p>
      ) : (
        <>
          <h3 className={cn(TEXT_MD, BODY, "mt-2 text-pretty")}>{live.question}</h3>
          <div className="mt-4">
            {!live.my_answer ? (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {live.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      disabled={pending !== null}
                      onClick={() => answer(live.id, option)}
                      className={cn(
                        TEXT_SM,
                        BODY,
                        "flex min-h-10 items-center justify-between gap-2 rounded-lg border px-4 py-2 text-left transition-colors hover:border-brand-teal hover:text-brand-teal disabled:opacity-60",
                        HAIRLINE,
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70",
                      )}
                    >
                      <span>{option}</span>
                      {pending === option && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-teal" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
                {failed && (
                  <p role="alert" className={cn(TEXT_SM, BODY, "mt-2")}>
                    Your answer didn&apos;t go through. Please try again.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className={cn(TEXT_SM, MUTED)}>
                  You answered: <span className="text-brand-teal">{live.my_answer}</span>
                </p>
                {live.results ? (
                  <>
                    <ul className="mt-2 flex flex-col gap-2">
                      {normalizeResults(live).map(({ option, pct }) => {
                        const mine = option === live.my_answer
                        return (
                          <li key={option}>
                            <div className={cn(TEXT_SM, "flex items-baseline justify-between gap-4")}>
                              <span className={mine ? BODY : MUTED}>{option}</span>
                              <span className={cn("tabular-nums", mine ? "text-brand-teal" : MUTED)}>{pct}%</span>
                            </div>
                            <PremiumBar pct={pct} highlight={mine} />
                          </li>
                        )
                      })}
                    </ul>
                    <p className={cn(TEXT_SM, MUTED, "mt-2 tabular-nums")}>Base: {live.answer_count} leaders</p>
                  </>
                ) : (
                  <p className={cn(TEXT_SM, BODY, "mt-2 tabular-nums")} role="status">
                    {answersSoFar(live.answer_count)}
                  </p>
                )}
              </>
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
    <section aria-labelledby="overview-leaders-title" className="flex flex-col">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="overview-leaders-title" className={cn(TEXT_SM, MUTED)}>
          What leaders are asking
        </h2>
        <button type="button" onClick={() => onSelectTab("community")} className={LINK}>
          See all
        </button>
      </div>
      <ul className={cn("mt-2 divide-y border-y", HAIRLINE, "divide-slate-700/60")}>
        {items.map((q) => (
          <li key={q.id}>
            <button
              type="button"
              onClick={() => onSelectTab("community")}
              className={cn(
                TEXT_SM,
                BODY,
                "flex w-full items-baseline gap-4 py-2 text-left transition-colors hover:text-brand-teal",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/70",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{q.question}</span>
              <span className={cn("shrink-0 tabular-nums", MUTED)}>
                {q.answer_count} {q.answer_count === 1 ? "answer" : "answers"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const PANEL = "flex flex-1 flex-col rounded-xl bg-brand-navy-2 p-6"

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
  if (loading || !summary) {
    return (
      <section aria-label="Your score" className={cn(PANEL, TEXT_SM, MUTED, "items-center justify-center gap-2")}>
        <Loader2 className="h-4 w-4 animate-spin text-brand-teal" aria-hidden="true" />
        Loading your score
      </section>
    )
  }

  const noLinkedScore = !summary.has_data || summary.my_score == null
  const resultsPending = surveyCompleted && noLinkedScore

  if (resultsPending) {
    return (
      <section aria-labelledby="overview-score-title" className={PANEL} role="status">
        <h2 id="overview-score-title" className={cn(TEXT_MD, BODY)}>
          Your results are on their way
        </h2>
        <p className={cn(TEXT_SM, MUTED, "mt-2 text-pretty")}>
          We will email you when your score is ready, usually within one working day.
        </p>
      </section>
    )
  }

  if (noLinkedScore) {
    return (
      <section aria-labelledby="overview-score-title" className={PANEL}>
        <h2 id="overview-score-title" className={cn(TEXT_MD, BODY)}>
          Get your score
        </h2>
        <p className={cn(TEXT_SM, MUTED, "mt-2 text-pretty")}>
          Complete the benchmark to see how your program compares.
        </p>
        <a
          href={SURVEY_HREF}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(LINK, "mt-4 inline-flex items-center gap-2 self-start")}
        >
          Start the benchmark
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
  const biggestGap = pillars.reduce<{ key: string; gap: number } | null>((best, p) => {
    if (p.mine == null || p.peer == null) return best
    const gap = p.peer - p.mine
    return gap > 0 && (!best || gap > best.gap) ? { key: p.key, gap } : best
  }, null)

  return (
    <section aria-labelledby="overview-score-title" className={PANEL}>
      <p id="overview-score-title" className={cn(TEXT_SM, MUTED)}>
        Your score
      </p>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[72px] font-bold leading-none tracking-tight tabular-nums text-slate-100">{score}</span>
        <span className={cn("text-xl tabular-nums", MUTED)}>/ 100</span>
        <span className="ml-auto text-xl font-semibold text-brand-teal">{band.name}</span>
      </div>

      <BandScale score={score} current={band.name} />

      {summary.percentile != null && (
        <div className="mt-6">
          <p className={cn(TEXT_SM, BODY)}>
            Higher than <span className="tabular-nums text-brand-teal">{Math.round(summary.percentile)}%</span> of
            your peer group
          </p>
          <p className={cn(TEXT_SM, MUTED, "tabular-nums")}>
            {capitalize(summary.peer_label ?? "your peer group")} · Base: {summary.peer_base ?? "n/a"}
          </p>
        </div>
      )}

      <ul className={cn("mt-6 flex flex-col divide-y border-t", HAIRLINE, "divide-slate-700/60")}>
        {pillars.map((p) => (
          <PillarRow key={p.key} label={p.label} mine={p.mine} peer={p.peer} isBiggestGap={biggestGap?.key === p.key} />
        ))}
      </ul>

      <div className="min-h-4 flex-1" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onSelectTab("score")}
        className={cn(LINK, "inline-flex items-center gap-2 self-start font-semibold")}
      >
        See full score
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  )
}

function BandScale({ score, current }: { score: number; current: string }) {
  const position = Math.min(Math.max(score, 0), 100)
  return (
    <div className="mt-4" role="img" aria-label={`Score ${score} of 100, ${current} band`}>
      <div className="relative">
        <div className="flex h-1.5 gap-0.5">
          {MMI_BANDS.map((b) => (
            <div
              key={b.name}
              style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
              className={b.name === current ? "bg-brand-teal" : "bg-slate-700"}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 bg-slate-100"
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="mt-2 flex gap-0.5" aria-hidden="true">
        {MMI_BANDS.map((b) => (
          <span
            key={b.name}
            style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
            className={cn(TEXT_SM, "min-w-0 truncate", b.name === current ? BODY : MUTED)}
          >
            {b.name}
          </span>
        ))}
      </div>
    </div>
  )
}

function PillarRow({
  label,
  mine,
  peer,
  isBiggestGap,
}: {
  label: string
  mine: number | null
  peer: number | null
  isBiggestGap: boolean
}) {
  const status = pillarStatus(mine)
  const peerLine = peer == null ? null : `${Math.round(peer)}% of peers have this`
  const description = `${label}: ${status.text}${isBiggestGap ? ", biggest gap" : ""}${
    peerLine ? `. ${peerLine}` : ""
  }`

  return (
    <li aria-label={description} className="py-2">
      <div className={cn(TEXT_SM, "flex items-baseline justify-between gap-4")} aria-hidden="true">
        <span className="min-w-0 truncate">
          <span className={BODY}>{label}</span>
          {isBiggestGap && <span className="ml-2 text-xs text-amber-400">Biggest gap</span>}
        </span>
        <span className={cn("shrink-0 font-semibold", isBiggestGap ? "text-amber-400" : status.className)}>
          {status.text}
        </span>
      </div>
      {peerLine && (
        <p className={cn("text-xs leading-5 tabular-nums", MUTED)} aria-hidden="true">
          {peerLine}
        </p>
      )}
    </li>
  )
}

function pillarStatus(mine: number | null): { text: string; className: string } {
  if (mine == null) return { text: "n/a", className: MUTED }
  if (mine >= 100) return { text: "In place", className: "text-brand-teal" }
  if (mine > 0) return { text: "Partly in place", className: BODY }
  return { text: "Not yet", className: MUTED }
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
    <div className="flex flex-col gap-8 lg:flex-row lg:items-stretch">
      <div className="flex min-w-0 flex-col gap-6 lg:w-[60%]">
        <AskBox onAsk={onAsk} />
        <hr className={HAIRLINE} />
        <WeeklyQuestion
          key={featured?.id ?? "none"}
          live={featured}
          onAnswer={answer}
          communityAvailable={communityAvailable}
          onSelectTab={onSelectTab}
        />
        <hr className={HAIRLINE} />
        <p className={cn(TEXT_SM, MUTED, "text-pretty")}>
          <strong className={cn("font-semibold", BODY)}>Have a question for your peers?</strong> Ask the community
          and get answers from Global Mobility leaders.{" "}
          <button
            type="button"
            onClick={() => onSelectTab("community")}
            className={cn(LINK, "inline-flex items-center gap-1 align-baseline font-semibold")}
          >
            Ask a question
            <ArrowRight className="h-4 w-4 self-center" aria-hidden="true" />
          </button>
        </p>
        <LeadersAsking items={others} onSelectTab={onSelectTab} />
      </div>
      <div className="flex min-w-0 flex-col lg:flex-1">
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
