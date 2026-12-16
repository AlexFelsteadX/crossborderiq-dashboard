"use client"

import { useState } from "react"
import type { KeyedMutator } from "swr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ArrowRight, Building2, Cpu, FileSpreadsheet, Loader2 } from "lucide-react"
import { PremiumBar } from "@/components/dashboard/premium-ui"
import { TEAM_MESSAGES, TeamHelpForm, postTeamHelp, type TeamHelpFields } from "@/components/dashboard/team-help-form"
import { TEAM_HELP_BUTTON_LABEL, TEAM_HELP_LINE } from "@/lib/ask-cbiq-signals"
import { MMI_BANDS, mmiBand } from "@/lib/scoring"
import { cn } from "@/lib/utils"
import { normalizeResults, type PulseBoard, type PulseLive } from "./community-panel"
import { COMPONENTS, type MySummary } from "./your-score-panel"

export { OVERVIEW_ASK_EXAMPLES } from "@/lib/ask-examples"

export const OVERVIEW_STARTER_QUESTIONS = [
  "How many companies my size outsource immigration?",
  "How many programs have AI in production?",
  "How many programs still run on spreadsheets?",
]

export const OVERVIEW_STARTER_ICONS = [Building2, Cpu, FileSpreadsheet]

const SURVEY_HREF = "https://www.cbiq.ai/survey"

const TEXT_SM = "text-sm leading-6"
const LABEL = "text-xs leading-5"

const BODY = "text-slate-100"
const MUTED = "text-slate-300"
const HAIRLINE = "border-slate-700/60"
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70 rounded-sm"
const LINK = cn(TEXT_SM, "text-brand-teal underline-offset-4 hover:underline", FOCUS)
const OUTLINE_BUTTON = cn(
  TEXT_SM,
  "inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-md border border-brand-teal px-4 font-semibold text-brand-teal transition-colors hover:bg-brand-teal/10 sm:w-auto",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy",
)

const SURFACE = "border border-slate-700/50 bg-brand-navy-2 shadow-[0_8px_24px_rgb(0_0_0/0.3)]"
const CARD = cn("flex flex-col rounded-xl px-5 py-5", SURFACE)
const STRIP = cn("flex flex-col gap-4 rounded-xl px-5 py-5 lg:flex-row lg:items-center lg:gap-8", SURFACE)
const PILL = cn(LABEL, "inline-flex items-center rounded-full border border-slate-700/70 bg-brand-navy font-medium")

type OverviewTarget = "score" | "community"

// The conversation itself is rendered into this box by the shared Ask CBIQ chat.
// It is always mounted so a question carried over from /pulse/answer can be asked on arrival.
function AskTheMarket({ chatHostRef }: { chatHostRef: (el: HTMLDivElement | null) => void }) {
  return (
    <section aria-label="Ask CBIQ" className="relative isolate px-1 py-8 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[460px] w-full max-w-5xl -translate-x-1/2"
        style={{
          background: "radial-gradient(ellipse 50% 50% at 50% 45%, rgb(var(--brand-teal-rgb) / 0.12), transparent 100%)",
        }}
      />
      <div ref={chatHostRef} className="flex flex-col" />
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
            className={cn("h-2.5 w-2.5 rounded-full", i < filled ? "bg-brand-teal" : "border border-slate-500")}
          />
        ))}
      </div>
      <p aria-hidden="true" className={cn(LABEL, "tabular-nums", MUTED)}>
        {label}
      </p>
    </div>
  )
}

function WeeklyQuestion({
  live,
  onAnswer,
  onCompose,
}: {
  live: PulseLive | null
  onAnswer: (id: string, option: string) => Promise<void>
  onCompose: () => void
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
    <section aria-labelledby="overview-week-label" className={CARD}>
      <h2 id="overview-week-label" className="sr-only">
        {"This week's peer question"}
      </h2>
      <span aria-hidden="true" className={cn(PILL, "self-start gap-2 border-brand-teal/30 px-2.5 py-0.5 text-slate-100")}>
        <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" />
        This week
      </span>
      {!live ? (
        <p className={cn(TEXT_SM, BODY, "mt-3")}>No question this week.</p>
      ) : (
        <>
          <h3 className={cn("mt-3 text-pretty text-base font-semibold leading-snug", BODY)}>{live.question}</h3>
          {!live.results && !live.my_answer && (
            <p className={cn(TEXT_SM, MUTED, "mt-1")}>Answer to see how other leaders responded.</p>
          )}
          <div className="mt-3">
            {live.results ? (
              <>
                {live.my_answer && (
                  <p className={cn(TEXT_SM, MUTED)}>
                    You answered: <span className={BODY}>{live.my_answer}</span>
                  </p>
                )}
                <ul className={cn("flex flex-col gap-2", live.my_answer && "mt-2")}>
                  {normalizeResults(live).map(({ option, pct }) => {
                    const mine = !!live.my_answer && option === live.my_answer
                    return (
                      <li key={option}>
                        <div className={cn(TEXT_SM, "flex items-baseline justify-between gap-4")}>
                          <span className={mine ? cn(BODY, "font-medium") : MUTED}>{option}</span>
                          <span className={cn("tabular-nums", mine ? BODY : MUTED)}>{pct}%</span>
                        </div>
                        <PremiumBar pct={pct} highlight={mine} />
                      </li>
                    )
                  })}
                </ul>
                <p className={cn(TEXT_SM, MUTED, "mt-2 tabular-nums")}>Base: {live.answer_count} leaders</p>
                {!live.my_answer && (
                  <p className={cn(LABEL, MUTED, "mt-1")}>Team preview. Answers from team accounts are not counted.</p>
                )}
              </>
            ) : !live.my_answer ? (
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
                        "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-brand-navy px-4 py-2 text-left transition-colors hover:border-brand-teal hover:bg-brand-navy-1 disabled:opacity-60",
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
                  You answered: <span className={BODY}>{live.my_answer}</span>
                </p>
                <AnswerProgress count={live.answer_count} />
              </>
            )}
          </div>
        </>
      )}
      <div className="mt-auto pt-5">
        <div className={cn("border-t pt-4", HAIRLINE)}>
          <button type="button" onClick={onCompose} className={cn(LINK, "inline-flex items-center gap-2")}>
            Ask your own question
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}

function LeadersAsking({
  items,
  onOpenQuestion,
}: {
  items: PulseLive[]
  onOpenQuestion: (questionId?: string) => void
}) {
  return (
    <section aria-labelledby="overview-leaders-title" className={CARD}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="overview-leaders-title" className={cn(TEXT_SM, MUTED, "font-medium")}>
          What leaders are asking
        </h2>
        <button type="button" onClick={() => onOpenQuestion()} className={LINK}>
          See all
        </button>
      </div>
      <ul className={cn("mt-2 divide-y", "divide-slate-700/60")}>
        {items.map((q) => (
          <li key={q.id}>
            <button
              type="button"
              onClick={() => onOpenQuestion(q.id)}
              className={cn(
                TEXT_SM,
                BODY,
                "flex w-full items-center gap-4 py-3 text-left transition-colors hover:text-brand-teal",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal/70",
              )}
            >
              <span className="line-clamp-2 min-w-0 flex-1 text-pretty">{q.question}</span>
              <span className={cn(PILL, "shrink-0 px-2.5 py-0.5 tabular-nums text-slate-300")}>
                {q.answer_count} {q.answer_count === 1 ? "answer" : "answers"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const EMPTY_TEAM_FORM: TeamHelpFields = { topic: "", note: "", sending: false, error: null }

function TalkToTeamLine() {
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
    <section aria-label={TEAM_HELP_BUTTON_LABEL} className={cn("flex flex-col gap-3 border-t pt-6", HAIRLINE)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p id="overview-team-line" className={cn(TEXT_SM, MUTED, "text-pretty")}>
          {TEAM_HELP_LINE}
        </p>
        {!form && !outcome && (
          <button
            type="button"
            onClick={() => setForm(EMPTY_TEAM_FORM)}
            aria-describedby="overview-team-line"
            className={OUTLINE_BUTTON}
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

const PILLAR_STATEMENTS: Record<(typeof COMPONENTS)[number]["key"], string> = {
  strategy: "A clearly defined mobility strategy",
  alignment: "Strategy aligned to business goals",
  future: "Ready for growing scope and complexity",
  techai: "Mobility technology and AI in use",
}

function ScoreStrip({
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
      <section aria-label="Your score" className={cn(STRIP, TEXT_SM, MUTED, "lg:justify-start")}>
        <span className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-brand-teal" aria-hidden="true" />
          Loading your score
        </span>
      </section>
    )
  }

  const noLinkedScore = !summary.has_data || summary.my_score == null
  const resultsPending = surveyCompleted && noLinkedScore

  if (resultsPending) {
    return (
      <section aria-labelledby="overview-score-title" className={STRIP} role="status">
        <div className="min-w-0">
          <h2 id="overview-score-title" className={cn("text-base font-semibold leading-snug", BODY)}>
            Your results are on their way
          </h2>
          <p className={cn(TEXT_SM, MUTED, "text-pretty")}>
            We will email you when your score is ready, usually within one working day.
          </p>
        </div>
      </section>
    )
  }

  if (noLinkedScore) {
    return (
      <section aria-labelledby="overview-score-title" className={cn(STRIP, "lg:justify-between")}>
        <div className="min-w-0">
          <h2 id="overview-score-title" className={cn("text-base font-semibold leading-snug", BODY)}>
            Get your score
          </h2>
          <p className={cn(TEXT_SM, MUTED, "text-pretty")}>Complete the benchmark to see how your program compares.</p>
        </div>
        <a href={SURVEY_HREF} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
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
    <section aria-labelledby="overview-score-title" className={STRIP}>
      <div className="flex shrink-0 flex-col">
        <h2 id="overview-score-title" className={cn(LABEL, MUTED)}>
          Your Global Mobility maturity score
        </h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-[40px] font-bold leading-none tracking-tight tabular-nums text-slate-50">{score}</span>
          <span className={cn("text-base tabular-nums", MUTED)}>/ 100</span>
          <span className="ml-2 text-base font-semibold text-brand-teal">{band.name}</span>
        </p>
      </div>

      <div className="min-w-0 lg:flex-1">
        <BandScale score={score} current={band.name} />
      </div>

      {(summary.percentile != null || biggestGap) && (
        <div className={cn("flex flex-col gap-1 lg:max-w-xs", TEXT_SM)}>
          {summary.percentile != null && (
            <p className={BODY}>
              Higher than <span className="font-bold tabular-nums text-slate-50">{Math.round(summary.percentile)}%</span>{" "}
              of your peer group
            </p>
          )}
          {biggestGap && (
            <p className={cn(MUTED, "text-pretty")}>
              Biggest gap: <span className={BODY}>{biggestGap.label}</span>
            </p>
          )}
        </div>
      )}

      <button type="button" onClick={() => onSelectTab("score")} className={OUTLINE_BUTTON}>
        See full score
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  )
}

function BandScale({ score, current }: { score: number; current: string }) {
  const position = Math.min(Math.max(score, 0), 100)
  return (
    <div role="img" aria-label={`Score ${score} of 100, ${current} band`}>
      <div className="relative">
        <div className="flex h-2.5 gap-0.5">
          {MMI_BANDS.map((b) => {
            const span = b.max - b.min + 1
            const reached = Math.min(Math.max((position - b.min) / span, 0), 1) * 100
            return (
              <div
                key={b.name}
                style={{ flexGrow: span, flexBasis: 0 }}
                className="overflow-hidden rounded-full bg-slate-700"
              >
                <div className="h-full bg-brand-teal" style={{ width: `${reached}%` }} />
              </div>
            )
          })}
        </div>
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-brand-teal bg-slate-50 shadow-[0_0_0_3px_var(--brand-navy-2)]"
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="mt-2 flex gap-0.5" aria-hidden="true">
        {MMI_BANDS.map((b) => (
          <span
            key={b.name}
            style={{ flexGrow: b.max - b.min + 1, flexBasis: 0 }}
            className={cn("min-w-0 truncate", LABEL, b.name === current ? BODY : MUTED)}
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
  chatHostRef,
  onSelectTab,
  onCompose,
  onOpenQuestion,
}: {
  board: PulseBoard | null | undefined
  communityAvailable: boolean
  supabase: SupabaseClient
  mutateBoard: KeyedMutator<PulseBoard | null>
  summary: MySummary | null
  summaryLoading: boolean
  surveyCompleted: boolean
  /** Receives the element the shared Ask CBIQ conversation renders into. */
  chatHostRef: (el: HTMLDivElement | null) => void
  onSelectTab: (tab: OverviewTarget) => void
  onCompose: () => void
  /** Opens Community at Live questions, or at one question's card when an id is given. */
  onOpenQuestion: (questionId?: string) => void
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
    <div className="flex flex-col gap-6 sm:gap-8">
      <AskTheMarket chatHostRef={chatHostRef} />

      <ScoreStrip summary={summary} loading={summaryLoading} surveyCompleted={surveyCompleted} onSelectTab={onSelectTab} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className={cn("flex flex-col [&>section]:flex-1", others.length === 0 && "md:col-span-2")}>
          <WeeklyQuestion key={featured?.id ?? "none"} live={featured} onAnswer={answer} onCompose={onCompose} />
        </div>
        {others.length > 0 && <LeadersAsking items={others} onOpenQuestion={onOpenQuestion} />}
      </div>

      <TalkToTeamLine />
    </div>
  )
}
