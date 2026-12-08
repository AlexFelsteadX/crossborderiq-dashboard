"use client"

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { Loader2 } from "lucide-react"
import { MAX_PENDING_ASK_CHARS, savePendingAsk } from "@/lib/pulse-handoff"

const DASHBOARD_PATH = "/premium-dashboard"
const INPUT_LABEL = "Ask a question about Global Mobility programs"

const STARTER_QUESTIONS = [
  "How many programs are investing in process automation?",
  "How many Global Mobility teams are using AI today?",
  "Where does Global Mobility report in other organizations?",
  "What does leadership expect from Global Mobility?",
]

export function ReportAskBox({
  signedIn,
  starterQuestions = STARTER_QUESTIONS,
}: {
  signedIn: boolean
  starterQuestions?: readonly string[]
}) {
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const question = input.trim()
    if (!question) {
      inputRef.current?.focus()
      return
    }
    setBusy(true)
    savePendingAsk(question)
    window.location.assign(
      signedIn ? DASHBOARD_PATH : `/login?next=${encodeURIComponent(DASHBOARD_PATH)}`,
    )
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
  }

  const fillQuestion = (question: string) => {
    setInput(question)
    inputRef.current?.focus()
  }

  return (
    <section
      aria-labelledby="ask-heading"
      className="mt-16 flex flex-col gap-5 rounded-2xl border border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3 p-6 md:p-8"
    >
      <div className="flex flex-col gap-2">
        <h2 id="ask-heading" className="text-2xl font-semibold text-balance">
          Ask CBIQ
        </h2>
        <p className="max-w-3xl leading-relaxed text-slate-300 text-pretty">
          Ask any question about how other Global Mobility programs operate and get an answer from the benchmark,
          with the number of responses behind it.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            aria-label={INPUT_LABEL}
            placeholder={INPUT_LABEL}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_PENDING_ASK_CHARS}
            disabled={busy}
            className="block h-12 w-full rounded-lg bg-slate-100 pl-4 pr-24 text-sm text-brand-navy placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-2 disabled:opacity-70"
          />
          <button
            type="submit"
            disabled={busy}
            className="absolute right-1.5 top-1.5 inline-flex h-9 items-center gap-2 rounded-md bg-brand-teal px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Ask
          </button>
        </div>

        <ul className="flex flex-wrap gap-2" aria-label="Starter questions">
          {starterQuestions.map((question) => (
            <li key={question}>
              <button
                type="button"
                onClick={() => fillQuestion(question)}
                disabled={busy}
                className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-left text-sm text-slate-200 transition-colors hover:border-primary/60 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal disabled:opacity-60"
              >
                {question}
              </button>
            </li>
          ))}
        </ul>
      </form>

      {!signedIn && (
        <p className="text-sm text-slate-400">Sign in with the code we email you and your answer will be waiting.</p>
      )}
    </section>
  )
}
