"use client"

import useSWRImmutable from "swr/immutable"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { PulseCard, PulseMessage } from "../pulse-card"
import { AskTheMarket } from "./ask-the-market"
import { messageForError } from "./messages"

interface AnswerResult {
  ok: boolean
  error?: string
  counted?: boolean
  question?: string
  options?: string[]
  my_answer?: string
  answer_count?: number
  results?: Record<string, number> | null
}

interface Props {
  q: string
  e: string
  a: string
  t: string
}

async function recordAnswer([, body]: [string, Props]): Promise<AnswerResult> {
  const res = await fetch("/api/pulse/answer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  try {
    return (await res.json()) as AnswerResult
  } catch {
    return { ok: false, error: "server_error" }
  }
}

export function PulseAnswerClient({ email, ...props }: Props & { email: string }) {
  const { data, error } = useSWRImmutable(["pulse-answer", props] as [string, Props], recordAnswer, {
    shouldRetryOnError: false,
  })

  if (error) return <PulseMessage {...messageForError("server_error")} />

  if (!data) {
    return (
      <PulseCard>
        <div className="flex items-center gap-3 text-slate-300" role="status">
          <Loader2 className="size-5 animate-spin text-brand-teal" aria-hidden="true" />
          <span>Recording your answer</span>
        </div>
      </PulseCard>
    )
  }

  if (!data.ok) return <PulseMessage {...messageForError(data.error)} />

  return <AnswerSummary result={data} email={email} />
}

function AnswerSummary({ result, email }: { result: AnswerResult; email: string }) {
  const count = result.answer_count ?? 0
  const results = result.results ?? null
  const options = result.options?.length ? result.options : Object.keys(results ?? {})
  const total = results ? Object.values(results).reduce((sum, n) => sum + (Number(n) || 0), 0) : 0

  return (
    <PulseCard>
      <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal">{"This week's peer question"}</p>
      <h1 className="mt-2 text-xl font-semibold leading-snug text-slate-50 text-balance md:text-2xl">{result.question}</h1>
      <p className="mt-4 text-sm text-slate-300">
        You answered: <span className="font-semibold text-slate-50">{result.my_answer}</span>
      </p>

      {results ? (
        <div className="mt-6">
          <ul className="flex flex-col gap-4">
            {options.map((option) => {
              const value = Number(results[option]) || 0
              const pct = total > 0 ? Math.round((value / total) * 100) : 0
              const mine = option === result.my_answer
              return (
                <li key={option}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={cn("text-slate-200", mine && "font-semibold text-slate-50")}>
                      {option}
                      {mine && <span className="sr-only"> (your answer)</span>}
                    </span>
                    <span className={cn("tabular-nums text-slate-300", mine && "font-semibold text-brand-teal")}>
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-700/50" aria-hidden="true">
                    <div
                      className={cn("h-full rounded-full", mine ? "bg-brand-teal" : "bg-slate-400/60")}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-5 text-xs text-slate-400">Base: {count} members</p>
        </div>
      ) : (
        <p className="mt-6 rounded-lg border border-slate-700/50 bg-brand-navy/40 p-4 text-sm leading-relaxed text-slate-300">
          {count} {count === 1 ? "answer" : "answers"} so far. Results appear once 10 leaders have answered. We will email you when they are in.
        </p>
      )}

      <AskTheMarket email={email} weeklyQuestion={result.question} />
    </PulseCard>
  )
}
