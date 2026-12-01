"use client"

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import type { KeyedMutator } from "swr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ArrowRight, Loader2 } from "lucide-react"
import { PremiumBar } from "@/components/dashboard/premium-ui"
import { TEAM_MESSAGES, TeamHelpForm, postTeamHelp, type TeamHelpFields } from "@/components/dashboard/team-help-form"
import { TEAM_HELP_BUTTON_LABEL, TEAM_HELP_LINE } from "@/lib/ask-cbiq-signals"
import { MMI_BANDS, mmiBand } from "@/lib/scoring"
import { cn } from "@/lib/utils"
import { normalizeResults, type PulseBoard, type PulseLive } from "./community-panel"
import { COMPONENTS, type MySummary } from "./your-score-panel"

const ASK_LABEL = "Ask a question about Global Mobility programs"
const ASK_EXAMPLES = [
  "How many companies my size outsource immigration?",
  "What do most programs keep in-house?",
  "How common is it to outsource tax in my industry?",
  "Who outsources payroll for their assignees?",
  "How many programs use a relocation management company?",
  "What are peers using AI for in Global Mobility?",
  "How many programs have AI in production?",
  "Is my industry ahead or behind on AI?",
  "Where are leaders piloting AI first?",
  "How many peers have not started with AI yet?",
  "What technology do programs my size use?",
  "How many programs still run on spreadsheets?",
  "Do larger programs use dedicated mobility technology?",
  "How does technology use differ by region?",
  "What are the top goals for mobility leaders this year?",
  "How many programs have a defined mobility strategy?",
  "Is mobility strategy aligned to the business in my sector?",
  "Where are peers focusing their investment?",
  "How do leaders measure the success of their program?",
  "What is the biggest pressure on mobility teams right now?",
  "Are cost pressures higher in my region?",
  "What do employees expect most from mobility today?",
  "How do pressures differ by company size?",
  "Where does Global Mobility report in most companies?",
  "How closely does mobility work with talent teams?",
  "How do peers in my industry structure their function?",
  "How many companies allow international remote work?",
  "How long do peers let employees work from abroad?",
  "Who assesses immigration risk for business travelers?",
  "How many peers track tax exposure on business travel?",
]

function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
const ASK_ROTATE_MS = 3500
const ASK_FADE_MS = 300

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

function AskBox({ onAsk }: { onAsk: (question: string) => void }) {
  const [value, setValue] = useState("")
  const [focused, setFocused] = useState(false)
  // Shuffled after mount so the server and client render the same markup.
  const [examples, setExamples] = useState<string[] | null>(null)
  const [exampleIndex, setExampleIndex] = useState(0)
  const [exampleVisible, setExampleVisible] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const rotating = !focused && value === ""

  useEffect(() => {
    setExamples(shuffled(ASK_EXAMPLES))
  }, [])

  useEffect(() => {
    if (!rotating || !examples) return
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (reducedMotion.matches) {
      setExampleIndex(0)
      setExampleVisible(true)
      return
    }
    let fadeTimer: ReturnType<typeof setTimeout> | undefined
    const interval = setInterval(() => {
      setExampleVisible(false)
      fadeTimer = setTimeout(() => {
        setExampleIndex((i) => (i + 1) % examples.length)
        setExampleVisible(true)
      }, ASK_FADE_MS)
    }, ASK_ROTATE_MS)
    return () => {
      clearInterval(interval)
      if (fadeTimer) clearTimeout(fadeTimer)
      setExampleVisible(true)
    }
  }, [rotating, examples])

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
        <input
          id="overview-ask-input"
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={1000}
          aria-label={ASK_LABEL}
          placeholder={focused ? ASK_LABEL : ""}
          className={cn(
            TEXT_SM,
            "h-14 w-full rounded-lg bg-slate-100 pl-4 pr-24 text-brand-navy placeholder:text-slate-500",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy",
          )}
        />
        {rotating && examples && (
          <span
            aria-hidden="true"
            className={cn(
              TEXT_SM,
              "pointer-events-none absolute inset-y-0 left-4 right-24 flex items-center truncate text-slate-500 transition-opacity duration-300 motion-reduce:transition-none",
              exampleVisible ? "opacity-100" : "opacity-0",
            )}
          >
            {examples[exampleIndex]}
          </span>
        )}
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
    </section>
  )
}

const RESULTS_THRESHOLD = 10

function AnswerProgress({ count }: { count: number }) {
  const filled = Math.min(Math.max(count, 0), RESULTS_THRESHOLD)
  const label = `${filled} of ${RESULTS_THRESHOLD} answers needed to reveal results`
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="img" aria-label={label} className="flex items-center gap-1.5">
        {Array.from({ length: RESULTS_THRESHOLD }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-2.5 w-2.5 rounded-full",
              i < filled ? "bg-brand-teal" : "border border-slate-500",
            )}
          />
        ))}
      </div>
      <p aria-hidden="true" className={cn("text-xs leading-5 tabular-nums", MUTED)}>
        {label}
      </p>
    </div>
  )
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
    <section
      aria-labelledby="overview-week-label"
      className="relative flex flex-col overflow-hidden rounded-xl bg-brand-navy-1 p-6"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-brand-teal" />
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
                        "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border px-4 py-2 text-left transition-colors hover:border-brand-teal hover:text-brand-teal disabled:opacity-60",
                        HAIRLINE,
                        "focus-visible:border-brand-teal focus-visible:text-brand-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70",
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
                  <AnswerProgress count={live.answer_count} />
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function AskPeersStrip({ onCompose }: { onCompose: () => void }) {
  return (
    <section
      aria-labelledby="overview-peers-title"
      className="flex flex-col gap-3 rounded-xl bg-brand-teal/[0.08] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
    >
      <div className="min-w-0">
        <h2 id="overview-peers-title" className={cn(TEXT_SM, BODY, "font-semibold")}>
          Have a question for your peers?
        </h2>
        <p className={cn(TEXT_SM, MUTED, "text-pretty")}>
          Ask the community and get answers from Global Mobility leaders.
        </p>
      </div>
      <button
        type="button"
        onClick={onCompose}
        className={cn(
          TEXT_SM,
          "h-10 w-full shrink-0 rounded-md bg-brand-teal px-4 font-semibold text-brand-navy transition-colors hover:bg-brand-teal/90 sm:w-auto",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy",
        )}
      >
        Ask a question
      </button>
    </section>
  )
}

const EMPTY_TEAM_FORM: TeamHelpFields = { topic: "", note: "", sending: false, error: null }

function TalkToTeamCard() {
  const [form, setForm] = useState<TeamHelpFields | null>(null)
  const [outcome, setOutcome] = useState<string | null>(null)

  const submit = async () => {
    if (!form || form.sending) return
    const topic = form.topic.trim()
    if (!topic) {
      setForm({ ...form, error: TEAM_MESSAGES.topic })
      return
    }
    setForm({ ...form, sending: true, error: null })
    const result = await postTeamHelp({ topic, note: form.note.trim(), question: "" })
    if ("topicError" in result) {
      setForm({ ...form, sending: false, error: result.topicError })
      return
    }
    setOutcome(result.outcome)
    setForm(null)
  }

  return (
    <section
      aria-labelledby="overview-team-title"
      className={cn("flex flex-col gap-3 rounded-xl border px-6 py-4", HAIRLINE)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h2 id="overview-team-title" className={cn(TEXT_SM, BODY, "font-semibold")}>
            {TEAM_HELP_BUTTON_LABEL}
          </h2>
          <p id="overview-team-line" className={cn(TEXT_SM, MUTED, "text-pretty")}>
            {TEAM_HELP_LINE}
          </p>
        </div>
        {!form && !outcome && (
          <button
            type="button"
            onClick={() => setForm(EMPTY_TEAM_FORM)}
            aria-describedby="overview-team-line"
            className={cn(
              TEXT_SM,
              "h-10 w-full shrink-0 rounded-md border border-brand-teal px-4 font-semibold text-brand-teal transition-colors hover:bg-brand-teal/10 sm:w-auto",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy",
            )}
          >
            {TEAM_HELP_BUTTON_LABEL}
          </button>
        )}
      </div>
      {outcome && (
        <p role="status" className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-slate-200">
          {outcome}
        </p>
      )}
      {form && (
        <TeamHelpForm
          idPrefix="overview-team"
          form={form}
          topicPlaceholder="For example: short-term assignment policy"
          onChange={setForm}
          onSubmit={submit}
          onCancel={() => setForm(null)}
        />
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

const PANEL = "flex flex-1 flex-col rounded-xl bg-brand-navy-1 p-6"

const PILLAR_STATEMENTS: Record<(typeof COMPONENTS)[number]["key"], string> = {
  strategy: "A clearly defined mobility strategy",
  alignment: "Strategy aligned to business goals",
  future: "Ready for growing scope and complexity",
  techai: "Mobility technology and AI in use",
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
  const biggestGap = COMPONENTS.reduce<{ label: string; gap: number } | null>((best, { key }) => {
    const mine = summary[`my_${key}` as const]
    const peer = summary[`peer_${key}` as const]
    if (mine == null || peer == null) return best
    const gap = peer - mine
    return gap > 0 && (!best || gap > best.gap) ? { label: PILLAR_STATEMENTS[key], gap } : best
  }, null)

  return (
    <section aria-labelledby="overview-score-title" className="flex flex-col rounded-xl bg-brand-navy-1 p-6">
      <p id="overview-score-title" className={cn(TEXT_SM, MUTED)}>
        Your Global Mobility maturity score
      </p>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[72px] font-bold leading-none tracking-tight tabular-nums text-slate-100">{score}</span>
        <span className={cn("text-xl tabular-nums", MUTED)}>/ 100</span>
        <span className="ml-auto text-xl font-semibold text-brand-teal">{band.name}</span>
      </div>

      <BandScale score={score} current={band.name} />

      {summary.percentile != null && (
        <p className={cn(TEXT_SM, BODY, "mt-4")}>
          Higher than <span className="tabular-nums text-brand-teal">{Math.round(summary.percentile)}%</span> of your
          peer group
        </p>
      )}

      {biggestGap && (
        <div className={cn("mt-4 border-t pt-4", HAIRLINE)}>
          <p className={cn("text-xs leading-5", MUTED)}>Your biggest gap</p>
          <p className={cn(TEXT_SM, BODY, "flex items-center gap-2 text-pretty")}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
            {biggestGap.label}
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => onSelectTab("score")}
        className={cn(LINK, "mt-4 inline-flex items-center gap-2 self-start font-semibold")}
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
  onCompose,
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
  onCompose: () => void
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
        <div className="mb-2">
          <AskBox onAsk={onAsk} />
        </div>
        <WeeklyQuestion
          key={featured?.id ?? "none"}
          live={featured}
          onAnswer={answer}
          communityAvailable={communityAvailable}
          onSelectTab={onSelectTab}
        />
        <AskPeersStrip onCompose={onCompose} />
        <LeadersAsking items={others} onSelectTab={onSelectTab} />
      </div>
      <div className="flex min-w-0 flex-col gap-6 lg:flex-1">
        <ScoreCard
          summary={summary}
          loading={summaryLoading}
          surveyCompleted={surveyCompleted}
          onSelectTab={onSelectTab}
        />
        <TalkToTeamCard />
      </div>
    </div>
  )
}
