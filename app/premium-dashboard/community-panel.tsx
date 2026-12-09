"use client"

import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react"
import { ChevronDown, Loader2, MessageSquare, Plus, X } from "lucide-react"
import type { KeyedMutator } from "swr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { Button } from "@/components/ui/button"
import type { PeerQuestionDraft } from "@/lib/ask-cbiq-signals"
import { PremiumInfo } from "@/components/dashboard/premium-info"
import { PremiumBar, PremiumChip, premiumOptionClass } from "@/components/dashboard/premium-ui"
import type { PremiumExplainerId } from "@/lib/premium-explainers"
import { cn } from "@/lib/utils"

export interface PulseLive {
  id: string
  question: string
  options: string[]
  asked_by_industry: string | null
  my_answer: string | null
  results: Record<string, number> | { option: string; value?: number; pct?: number; count?: number }[] | null
  answer_count: number
  closes_at: string | null
  mine?: boolean
}

export interface PulseArchiveItem {
  id: string
  question: string
  closed_at: string | null
  answers: number
  headline: string | null
}

export interface PulseBoard {
  ok: boolean
  live: PulseLive[] | null
  archive: PulseArchiveItem[] | null
  can_submit: boolean
  tier?: "free" | "premium" | null
}

export type ComposeRequest = { id: number; draft?: PeerQuestionDraft }
export type CommunityFocus = { id: number; questionId?: string }

const liveCardDomId = (questionId: string) => `pulse-card-${questionId}`

const HERO_CARD = "rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 md:p-8 shadow-sm"
const ASK_ACCENT = "border-brand-teal/40 border-l-4 border-l-brand-teal"
const LIST_CARD = "rounded-xl border border-slate-700/50 bg-brand-navy-2/40"
const FIELD =
  "rounded-lg border border-slate-700/60 bg-brand-navy/40 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"

const MIN_LEN = 10
const MAX_LEN = 300
const OPTION_MAX = 60
const MIN_OPTIONS = 2
const MAX_OPTIONS = 5
const QUICK_OPTIONS = ["Yes", "No", "Not sure"]
const SUGGEST_MIN_LEN = 15
const SUGGEST_LIMIT = 5
const SUGGEST_FAILED = "Could not suggest answers. Please write your own."

const STEPS = [
  {
    title: "You ask",
    caption: "Post a question with your own answer options. It goes live to members instantly.",
  },
  {
    title: "Peers answer",
    caption: "Verified mobility leaders answer with one tap. Nobody’s answer is ever identified.",
  },
  {
    title: "Results reveal",
    caption: "Live results appear once 10 leaders have answered. Answer to see them.",
  },
]

const HOUSE_RULES =
  "Ask what you’d ask the room, including about specific providers. Questions and answers are published anonymously. One live question per member at a time."
const ONE_LIVE = "You have a live question running. You can ask another when it closes."
const SUBMITTED = "Your question is live. Results reveal once 10 leaders have answered."

function formatDate(value: string | null): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
}

function formatMonth(value: string | null): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-US", { month: "long", year: "numeric" })
}

const leadersAnswered = (n: number) => (n === 1 ? "1 leader has answered" : `${n} leaders have answered`)
const answersLabel = (n: number) => (n === 1 ? "1 answer" : `${n} answers`)

/** Accepts results as counts or percentages, keyed object or array, and returns shares in option order. */
export function normalizeResults(live: PulseLive): { option: string; pct: number }[] {
  const raw = live.results
  if (!raw) return []
  const entries: [string, number][] = Array.isArray(raw)
    ? raw.map((r) => [r.option, Number(r.pct ?? r.value ?? r.count ?? 0)])
    : Object.entries(raw).map(([k, v]) => [k, Number(v) || 0])
  const total = entries.reduce((s, [, v]) => s + v, 0)
  const byOption = new Map(entries)
  const order = live.options?.length ? live.options : entries.map(([k]) => k)
  return order.map((option) => ({
    option,
    pct: total > 0 ? Math.round(((byOption.get(option) ?? 0) / total) * 100) : 0,
  }))
}

function rpcErrorCode(data: unknown, error: { message?: string } | null): string | null {
  const fromData =
    data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error) : null
  if (fromData) return fromData
  if (data && typeof data === "object" && "ok" in data && (data as { ok: unknown }).ok === false) return "unknown"
  if (error) {
    const msg = error.message ?? ""
    if (msg.includes("one_live_question")) return "one_live_question"
    if (msg.includes("options")) return "options"
    if (msg.includes("length")) return "length"
    return "unknown"
  }
  return null
}

function CommunitySection({
  id,
  title,
  info,
  sectionRef,
  children,
}: {
  id: string
  title: string
  info: PremiumExplainerId
  sectionRef?: Ref<HTMLElement>
  children: ReactNode
}) {
  return (
    <section ref={sectionRef} aria-labelledby={id} className="scroll-mt-6">
      <div className="mb-4 flex items-center gap-2">
        <h2 id={id} className="text-xl font-bold text-slate-100">
          {title}
        </h2>
        <PremiumInfo id={info} />
      </div>
      {children}
    </section>
  )
}

function StepsBand() {
  return (
    <div
      role="group"
      aria-label="How Community questions work"
      className="mb-4 grid grid-cols-1 gap-x-4 gap-y-3 rounded-lg bg-slate-800/30 px-4 py-3 sm:grid-cols-3"
    >
      {STEPS.map((step, i) => (
        <div key={step.title} className="flex gap-2">
          <span
            aria-hidden="true"
            className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-teal/15 text-[11px] font-semibold text-brand-teal"
          >
            {i + 1}
          </span>
          <p className="text-xs leading-relaxed text-slate-400">
            <span className="font-semibold text-slate-200">{step.title}.</span> {step.caption}
          </p>
        </div>
      ))}
    </div>
  )
}

function ResultBars({ live, myAnswer }: { live: PulseLive; myAnswer: string | null }) {
  const rows = normalizeResults(live)

  return (
    <ul className="flex flex-col gap-3">
      {rows.map(({ option, pct }) => {
        const mine = !!myAnswer && option === myAnswer
        return (
          <li key={option}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className={mine ? "font-semibold text-slate-100" : "text-slate-300"}>
                {option}
                {mine && <span className="text-brand-teal"> (you)</span>}
              </span>
              <span className={cn("tabular-nums", mine ? "font-semibold text-brand-teal" : "text-slate-400")}>
                {pct}%
              </span>
            </div>
            <PremiumBar pct={pct} highlight={mine} />
          </li>
        )
      })}
    </ul>
  )
}

function LivePulseCard({
  live,
  onAnswer,
}: {
  live: PulseLive
  onAnswer: (id: string, option: string) => Promise<void>
}) {
  const [pending, setPending] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const titleId = `pulse-live-${live.id}`
  const answered = live.my_answer
  const closesOn = formatDate(live.closes_at)

  const answer = async (option: string) => {
    setPending(option)
    setFailed(false)
    try {
      await onAnswer(live.id, option)
    } catch {
      setFailed(true)
    } finally {
      setPending(null)
    }
  }

  return (
    <article aria-labelledby={titleId} className={cn(LIST_CARD, "p-5")}>
      <div className="flex flex-wrap items-center gap-2">
        <PremiumChip>Live</PremiumChip>
        {live.mine && <PremiumChip tone="amber">Your question</PremiumChip>}
        <span className="text-xs text-slate-400">
          {live.asked_by_industry ? `Asked by a member · ${live.asked_by_industry}` : "Asked by the CBIQ team"}
        </span>
      </div>
      <h3 id={titleId} className="mt-3 text-base font-semibold leading-snug text-slate-100 text-balance">
        {live.question}
      </h3>

      <div className="mt-4">
        {live.results ? (
          <>
            <ResultBars live={live} myAnswer={answered} />
            {answered ? (
              <p className="mt-4 text-sm text-slate-300">
                Your answer is in the pool. It stays anonymous, like everything here.
              </p>
            ) : (
              <p className="mt-4 text-xs text-slate-400">Team preview. Answers from team accounts are not counted.</p>
            )}
          </>
        ) : !answered ? (
          <div className="flex flex-col gap-2">
            {live.options.map((option) => (
              <button
                key={option}
                type="button"
                disabled={pending !== null}
                onClick={() => answer(option)}
                className={cn(
                  premiumOptionClass(false),
                  "flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal disabled:opacity-60",
                )}
              >
                <span>{option}</span>
                {pending === option && <Loader2 className="h-4 w-4 animate-spin text-brand-teal" aria-hidden="true" />}
              </button>
            ))}
            {failed && (
              <p role="alert" className="text-sm text-amber-300">
                Your answer didn&apos;t go through. Please try again.
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-300">
            Results appear once 10 leaders have answered. {live.answer_count} so far.
          </p>
        )}
      </div>

      <p className="mt-4 text-xs text-slate-400">
        {[
          leadersAnswered(live.answer_count),
          closesOn ? `closes ${closesOn}` : null,
          !answered && !live.results ? "answer to see the live results" : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </article>
  )
}

function LiveFeed({
  items,
  onAnswer,
  sectionRef,
  highlightId,
}: {
  items: PulseLive[]
  onAnswer: (id: string, option: string) => Promise<void>
  sectionRef: Ref<HTMLElement>
  highlightId: string | null
}) {
  return (
    <CommunitySection id="pulse-feed-title" title="Live questions" info="communityFeed" sectionRef={sectionRef}>
      {items.length === 0 ? (
        <div className={cn(LIST_CARD, "p-5")}>
          <PremiumChip>Live</PremiumChip>
          <p className="mt-3 text-slate-200">No live questions right now. Yours could be first.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((live) => (
            <li
              key={live.id}
              id={liveCardDomId(live.id)}
              className={cn(
                "scroll-mt-6 rounded-xl outline-2 outline-offset-2 transition-[outline-color] duration-700",
                highlightId === live.id ? "outline-brand-teal" : "outline-transparent",
              )}
            >
              <LivePulseCard live={live} onAnswer={onAnswer} />
            </li>
          ))}
        </ul>
      )}
    </CommunitySection>
  )
}

type AnswerFormat = "quick" | "custom"

function optionsProblem(options: string[]): boolean {
  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) return true
  if (options.some((o) => o.length === 0 || o.length > OPTION_MAX)) return true
  return new Set(options.map((o) => o.toLowerCase())).size !== options.length
}

function isQuickOptions(options: string[]) {
  return (
    options.length === QUICK_OPTIONS.length &&
    options.every((o, i) => o.trim().toLowerCase() === QUICK_OPTIONS[i].toLowerCase())
  )
}

function AskCard({
  onSubmit,
  draft,
  focusOnMount,
}: {
  onSubmit: (q: string, options: string[]) => Promise<string | null>
  draft: PeerQuestionDraft | null
  focusOnMount: boolean
}) {
  const draftIsQuick = !draft || isQuickOptions(draft.options)
  const [text, setText] = useState(draft?.question.slice(0, MAX_LEN) ?? "")
  const [format, setFormat] = useState<AnswerFormat>(draftIsQuick ? "quick" : "custom")
  const [custom, setCustom] = useState<string[]>(
    draft && !draftIsQuick ? draft.options.slice(0, MAX_OPTIONS).map((o) => o.slice(0, OPTION_MAX)) : ["", ""],
  )
  const cardRef = useRef<HTMLElement>(null)
  const questionRef = useRef<HTMLTextAreaElement>(null)
  const triggerRef = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(focusOnMount)
  const refocusTrigger = useRef(false)

  useEffect(() => {
    if (!focusOnMount) return
    cardRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
  }, [focusOnMount])

  useEffect(() => {
    if (expanded) {
      const box = questionRef.current
      box?.focus({ preventScroll: true })
      box?.setSelectionRange(box.value.length, box.value.length)
    } else if (refocusTrigger.current) {
      refocusTrigger.current = false
      triggerRef.current?.focus()
    }
  }, [expanded])

  const collapse = () => {
    refocusTrigger.current = true
    setExpanded(false)
  }
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestCount, setSuggestCount] = useState(0)
  const [suggestError, setSuggestError] = useState<string | null>(null)
  const [pendingSuggestion, setPendingSuggestion] = useState<string[] | null>(null)
  const len = text.trim().length
  const suggestLimitReached = suggestCount >= SUGGEST_LIMIT
  const canSuggest = len >= SUGGEST_MIN_LEN && !suggesting && !suggestLimitReached

  const clearError = (code: string) => {
    if (error === code) setError(null)
  }

  const applySuggestion = (options: string[]) => {
    setCustom(options.slice(0, MAX_OPTIONS).map((o) => o.slice(0, OPTION_MAX)))
    setFormat("custom")
    setPendingSuggestion(null)
    clearError("options")
  }

  const suggestAnswers = async () => {
    if (!canSuggest) return
    setSuggesting(true)
    setSuggestError(null)
    setPendingSuggestion(null)
    try {
      const res = await fetch("/api/pulse/suggest-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text.trim() }),
      })
      const data: { options?: unknown; error?: unknown } = await res.json().catch(() => ({}))
      const options = Array.isArray(data.options)
        ? data.options.filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        : []
      if (!res.ok || options.length < MIN_OPTIONS) {
        setSuggestError(typeof data.error === "string" ? data.error : SUGGEST_FAILED)
        return
      }
      setSuggestCount((n) => n + 1)
      const hasOwnAnswers = format === "custom" && custom.some((o) => o.trim().length > 0)
      if (hasOwnAnswers) setPendingSuggestion(options)
      else applySuggestion(options)
    } catch {
      setSuggestError(SUGGEST_FAILED)
    } finally {
      setSuggesting(false)
    }
  }

  const updateOption = (index: number, value: string) => {
    setCustom((rows) => rows.map((row, i) => (i === index ? value : row)))
    clearError("options")
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const options = format === "quick" ? QUICK_OPTIONS : custom.map((o) => o.trim())
    if (len < MIN_LEN || len > MAX_LEN) {
      setError("length")
      return
    }
    if (optionsProblem(options)) {
      setError("options")
      return
    }
    setSubmitting(true)
    setError(null)
    const code = await onSubmit(text.trim(), options)
    setSubmitting(false)
    if (code) {
      setError(code)
      return
    }
    setText("")
    setCustom(["", ""])
    setFormat("quick")
    setExpanded(false)
  }

  if (error === "one_live_question") return <TopLine>{ONE_LIVE}</TopLine>

  const expand = () => setExpanded(true)

  if (!expanded) {
    return (
      <section ref={cardRef} aria-labelledby="pulse-ask-title" className="scroll-mt-6">
        {/* The field and button are the keyboard targets; the card click is a pointer convenience. */}
        <div
          onClick={expand}
          className={cn(
            "flex cursor-pointer gap-4 rounded-xl border bg-brand-teal/5 p-6 shadow-sm transition-colors hover:border-brand-teal/70 md:p-8",
            ASK_ACCENT,
          )}
        >
          <MessageSquare className="mt-1 h-6 w-6 shrink-0 text-brand-teal" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <h2 id="pulse-ask-title" className="text-xl font-bold text-slate-100">
                  Ask your peers
                </h2>
                <span onClick={(e) => e.stopPropagation()}>
                  <PremiumInfo id="communityAsk" />
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-300 text-pretty">
                Put a question to Global Mobility leaders. It goes live straight away and you stay anonymous.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="pulse-ask-quick" className="sr-only">
                Your question
              </label>
              <input
                ref={triggerRef}
                id="pulse-ask-quick"
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return
                  e.preventDefault()
                  expand()
                }}
                maxLength={MAX_LEN}
                aria-controls="pulse-ask-form"
                aria-expanded={false}
                placeholder="Type your question..."
                className={cn(FIELD, "h-11 min-w-0 flex-1 cursor-pointer px-4")}
              />
              <Button
                type="button"
                aria-controls="pulse-ask-form"
                aria-expanded={false}
                onClick={(e) => {
                  e.stopPropagation()
                  expand()
                }}
                className="h-11 w-full bg-brand-teal px-5 font-semibold text-brand-navy hover:bg-brand-teal/90 sm:w-auto"
              >
                Ask a question
              </Button>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section ref={cardRef} aria-labelledby="pulse-ask-title" className="scroll-mt-6">
      <div className="mb-2 flex items-center gap-2">
        <h2 id="pulse-ask-title" className="text-sm font-semibold text-slate-200">
          Ask your peers
        </h2>
        <PremiumInfo id="communityAsk" />
      </div>

      <div className={cn(HERO_CARD, ASK_ACCENT)}>
          <form id="pulse-ask-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <label htmlFor="pulse-question" className="text-sm font-medium text-slate-200">
                Your question
              </label>
              <textarea
                ref={questionRef}
                id="pulse-question"
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  clearError("length")
                }}
                maxLength={MAX_LEN}
                rows={3}
                aria-describedby="pulse-question-counter"
                aria-invalid={error === "length"}
                placeholder="What would you ask every Global Mobility leader in the room?"
                className={cn(FIELD, "w-full resize-y px-4 py-3")}
              />
              <p
                id="pulse-question-counter"
                aria-live="polite"
                className={cn("text-xs tabular-nums", error === "length" ? "text-amber-300" : "text-slate-400")}
              >
                {len}/{MAX_LEN}
                {error === "length" && ` · Questions need ${MIN_LEN} to ${MAX_LEN} characters.`}
              </p>
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-medium text-slate-200">Answer options</legend>
              <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    { value: "quick", label: "Yes / No / Not sure" },
                    { value: "custom", label: "Write my own answers" },
                  ] as const
                ).map((choice) => {
                  const active = format === choice.value
                  return (
                    <label
                      key={choice.value}
                      className={cn(
                        premiumOptionClass(active),
                        "flex cursor-pointer items-center gap-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-teal",
                      )}
                    >
                      <input
                        type="radio"
                        name="pulse-format"
                        value={choice.value}
                        checked={active}
                        onChange={() => {
                          setFormat(choice.value)
                          clearError("options")
                        }}
                        className="h-4 w-4 accent-brand-teal"
                      />
                      <span className="font-medium">{choice.label}</span>
                    </label>
                  )
                })}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={suggestAnswers}
                    disabled={!canSuggest}
                    aria-describedby="pulse-suggest-help"
                    className="gap-2 border-brand-teal/40 bg-transparent text-brand-teal hover:bg-brand-teal/10 hover:text-brand-teal"
                  >
                    {suggesting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {suggesting ? "Drafting..." : suggestCount > 0 ? "Suggest again" : "Suggest answers"}
                  </Button>
                  <p id="pulse-suggest-help" className="text-xs text-slate-400">
                    {suggestLimitReached
                      ? "Edit the answers above or write your own."
                      : "Not sure what the answers should be? CBIQ can draft them for you to edit."}
                  </p>
                </div>

                {pendingSuggestion && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-700/60 bg-brand-navy/40 px-4 py-3"
                  >
                    <p className="mr-auto text-sm text-slate-200">
                      Replace the answers you wrote with CBIQ&apos;s draft?
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => applySuggestion(pendingSuggestion)}
                      className="bg-brand-teal font-semibold text-brand-navy hover:bg-brand-teal/90"
                    >
                      Replace my answers
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPendingSuggestion(null)}
                      className="border-slate-700/60 bg-transparent text-slate-200 hover:bg-brand-teal/10 hover:text-slate-100"
                    >
                      Keep mine
                    </Button>
                  </div>
                )}

                {suggestError && (
                  <p role="alert" className="text-xs text-amber-300">
                    {suggestError}
                  </p>
                )}
              </div>

              {format === "quick" ? (
                <ul className="flex flex-wrap gap-2" aria-label="Answers members will see">
                  {QUICK_OPTIONS.map((o) => (
                    <li key={o}>
                      <PremiumChip tone="neutral" className="font-normal">
                        {o}
                      </PremiumChip>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col gap-2">
                  {custom.map((value, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <label htmlFor={`pulse-option-${i}`} className="sr-only">
                        Answer {i + 1}
                      </label>
                      <input
                        id={`pulse-option-${i}`}
                        type="text"
                        value={value}
                        maxLength={OPTION_MAX}
                        onChange={(e) => updateOption(i, e.target.value)}
                        placeholder={`Answer ${i + 1}`}
                        aria-invalid={error === "options"}
                        className={cn(FIELD, "min-w-0 flex-1 px-4 py-2.5")}
                      />
                      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-slate-500">
                        {value.length}/{OPTION_MAX}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setCustom((rows) => rows.filter((_, idx) => idx !== i))
                          clearError("options")
                        }}
                        disabled={custom.length <= MIN_OPTIONS}
                        aria-label={`Remove answer ${i + 1}`}
                        className="shrink-0 border-slate-700/60 bg-transparent text-slate-300 hover:bg-brand-teal/10 hover:text-slate-100"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                  {custom.length < MAX_OPTIONS && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCustom((rows) => [...rows, ""])}
                      className="w-fit text-brand-teal hover:bg-brand-teal/10 hover:text-brand-teal"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add an answer
                    </Button>
                  )}
                </div>
              )}

              {error === "options" && (
                <p role="alert" className="text-xs text-amber-300">
                  {`Give ${MIN_OPTIONS} to ${MAX_OPTIONS} different answers, each up to ${OPTION_MAX} characters.`}
                </p>
              )}
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-3">
              {error === "unknown" && (
                <p role="alert" className="mr-auto text-sm text-amber-300">
                  Your question didn&apos;t go through. Please try again.
                </p>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={collapse}
                disabled={submitting}
                className="text-slate-300 hover:bg-brand-teal/10 hover:text-slate-100"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="gap-2 bg-brand-teal px-5 font-semibold text-brand-navy hover:bg-brand-teal/90"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Post question
              </Button>
            </div>
          </form>
          <p className="mt-4 text-xs text-slate-400">{HOUSE_RULES}</p>
        </div>
    </section>
  )
}

function TopLine({ children }: { children: ReactNode }) {
  return (
    <p className={cn("rounded-lg border bg-brand-teal/5 px-4 py-3 text-sm text-slate-200", ASK_ACCENT)}>
      {children}
    </p>
  )
}

function HowItWorks() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="pulse-how-it-works"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded text-sm font-medium text-brand-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
      >
        How it works
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div id="pulse-how-it-works" className="mt-3">
          <StepsBand />
        </div>
      )}
    </div>
  )
}

const ARCHIVE_INITIAL = 3
const ARCHIVE_STEP = 10

function Archive({ items }: { items: PulseArchiveItem[] }) {
  const [visible, setVisible] = useState(ARCHIVE_INITIAL)
  const shown = items.slice(0, visible)
  return (
    <CommunitySection id="pulse-archive-title" title="Past questions" info="communityArchive">
      {items.length === 0 ? (
        <p className={cn(LIST_CARD, "px-5 py-4 text-sm text-slate-400")}>No past questions yet.</p>
      ) : (
        <ul className={cn(LIST_CARD, "divide-y divide-slate-700/50 px-5")}>
          {shown.map((item) => {
            const month = formatMonth(item.closed_at)
            const meta = item.headline ? [month, answersLabel(item.answers)].filter(Boolean).join(" · ") : month
            return (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm leading-relaxed text-slate-100">{item.question}</p>
                  {meta && <p className="mt-1 text-xs text-slate-400">{meta}</p>}
                </div>
                {item.headline ? (
                  <p className="max-w-[45%] shrink-0 text-right text-sm font-semibold text-brand-teal">
                    {item.headline}
                  </p>
                ) : (
                  <p className="shrink-0 text-right text-sm tabular-nums text-slate-300">
                    {answersLabel(item.answers)}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {items.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((n) => n + ARCHIVE_STEP)}
          className="mt-3 rounded text-sm font-medium text-brand-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
        >
          Show more
        </button>
      )}
      <p className="mt-3 text-xs text-slate-400">
        Every result is aggregated and only published at 10 or more answers.
      </p>
    </CommunitySection>
  )
}

export function CommunityPanel({
  board,
  supabase,
  mutate,
  compose = null,
  focus = null,
}: {
  board: PulseBoard
  supabase: SupabaseClient
  mutate: KeyedMutator<PulseBoard | null>
  /** Set when the member arrives to ask: focuses the ask form and, with a draft, prefills it. */
  compose?: ComposeRequest | null
  /** Set when the member arrives to read: scrolls to Live questions or to one question's card. */
  focus?: CommunityFocus | null
}) {
  const live: PulseLive[] = Array.isArray(board.live) ? board.live : []

  const answer = async (id: string, option: string) => {
    const { data, error } = await supabase.rpc("answer_pulse", {
      p_question_id: id,
      p_answer: option,
    })
    if (rpcErrorCode(data, error)) throw new Error("answer_failed")
    await mutate()
  }

  const submit = async (question: string, options: string[]) => {
    const { data, error } = await supabase.rpc("submit_pulse_question", {
      p_question: question,
      p_options: options,
    })
    const code = rpcErrorCode(data, error)
    if (!code) {
      setPosted(true)
      await mutate()
    }
    return code
  }

  const liveRef = useRef<HTMLElement>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [posted, setPosted] = useState(false)
  const handledFocus = useRef<number | null>(null)
  const ownLive = live.find((q) => q.mine) ?? null

  const showQuestion = (questionId: string | null) => {
    const target = questionId ? document.getElementById(liveCardDomId(questionId)) : liveRef.current
    target?.scrollIntoView({ block: "start", behavior: "smooth" })
    setHighlightId(questionId)
  }

  useEffect(() => {
    if (!focus || handledFocus.current === focus.id) return
    handledFocus.current = focus.id
    const targetId = focus.questionId && live.some((q) => q.id === focus.questionId) ? focus.questionId : null
    showQuestion(targetId)
  }, [focus, live])

  useEffect(() => {
    if (!highlightId) return
    const timer = window.setTimeout(() => setHighlightId(null), 2000)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  const viewOwn = ownLive ? (
    <button
      type="button"
      onClick={() => showQuestion(ownLive.id)}
      className="rounded font-medium text-brand-teal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
    >
      View your question
    </button>
  ) : null

  let top: ReactNode
  if (posted) {
    top = (
      <p
        role="status"
        className="rounded-lg border border-brand-teal/30 bg-brand-teal/10 px-4 py-3 text-sm font-medium text-slate-100"
      >
        {SUBMITTED} {viewOwn}
      </p>
    )
  } else if (board.can_submit) {
    top = (
      <AskCard
        key={compose?.id ?? 0}
        onSubmit={submit}
        draft={compose?.draft ?? null}
        focusOnMount={Boolean(compose)}
      />
    )
  } else if (ownLive) {
    top = <TopLine>Your question is live. You can ask another when it closes. {viewOwn}</TopLine>
  } else {
    top = <TopLine>{ONE_LIVE}</TopLine>
  }

  return (
    <div className="flex flex-col gap-14">
      {top}
      <LiveFeed items={live} onAnswer={answer} sectionRef={liveRef} highlightId={highlightId} />
      <Archive items={board.archive ?? []} />
      <HowItWorks />
    </div>
  )
}
