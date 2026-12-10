"use client"

import type { ReactNode } from "react"
import { FLOOR } from "@/lib/hr-vendor-data"
import { BarList, CARD_CLASS, Chip, FloorState, useEntered } from "@/components/hr-preview/ui"
import { sortedOptions, type LeaderOption, type LeaderQuestion } from "@/lib/hr-leader-dashboard"

export const NO_LEADER_PROMPT = "Choose a leader in View as to see the dashboard as they would."

export function YourAnswerChip() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--brand-teal)]/60 bg-[var(--brand-teal)]/15 px-2 py-0.5 text-[11px] font-semibold text-teal-100">
      Your answer
    </span>
  )
}

export function ComingSoonPill() {
  return (
    <span className="ml-2 inline-flex items-center rounded-full border border-slate-600 bg-slate-700/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
      Coming soon
    </span>
  )
}

export function LeaderCard({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`${CARD_CLASS} flex flex-col gap-4 ${className}`}>
      {title && <h3 className="text-sm font-semibold text-slate-100 text-pretty">{title}</h3>}
      {children}
    </section>
  )
}

export function NoLeaderCard() {
  return (
    <LeaderCard>
      <p className="text-sm leading-relaxed text-slate-300 text-pretty">{NO_LEADER_PROMPT}</p>
    </LeaderCard>
  )
}

/** Footer reading "base {base}" plus " · multiple selections" for multi questions. */
export function LeaderFooter({ base, multi }: { base: number; multi: boolean }) {
  return (
    <p className="text-xs text-slate-400 tabular-nums">{`base ${base}${multi ? " · multiple selections" : ""}`}</p>
  )
}

/**
 * FloorState reads its target from the shared FLOOR constant. When the live floor
 * from the database matches, reuse it unchanged; otherwise render the same layout
 * with the live floor so the figure is never wrong.
 */
export function LeaderFloorState({ base, floor, compact }: { base: number; floor: number; compact?: boolean }) {
  if (floor === FLOOR) return <FloorState base={base} compact={compact} />
  const progress = Math.min(100, (base / Math.max(floor, 1)) * 100)
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 px-4 text-center ${
        compact ? "py-3" : "min-h-40 py-8"
      }`}
    >
      <p className="text-sm font-medium text-slate-300">Not enough responses yet</p>
      <div className="flex w-full max-w-32 flex-col items-center gap-1.5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
          <div className="h-full rounded-full bg-slate-500" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-xs text-slate-400 tabular-nums">{`${base} of ${floor}`}</span>
      </div>
    </div>
  )
}

/**
 * BarList with the leader's own answers marked. "compare" draws the leader's bars
 * solid teal and every other bar muted slate; "explore" keeps the BarList look and
 * only adds the chip. With no own answers it falls back to BarList itself.
 */
export function AnswerBarList({
  options,
  mine,
  label,
  emphasis,
}: {
  options: LeaderOption[]
  mine: string[]
  label: string
  emphasis: "compare" | "explore"
}) {
  const entered = useEntered()
  const sorted = sortedOptions(options)
  if (mine.length === 0) {
    return <BarList bars={sorted.map((o) => ({ label: o.option, count: o.count, pct: o.pct }))} label={label} />
  }
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {sorted.map((o) => {
        const own = mine.includes(o.option)
        const fill =
          emphasis === "explore"
            ? "bg-gradient-to-r from-primary to-[var(--brand-teal)]"
            : own
              ? "bg-[var(--brand-teal)]"
              : "bg-slate-500/70"
        return (
          <li key={o.option} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex flex-wrap items-center gap-2 text-sm leading-snug text-slate-200 text-pretty">
                {o.option}
                {own && <YourAnswerChip />}
              </span>
              <span
                className={`shrink-0 text-sm font-semibold tabular-nums ${
                  own || emphasis === "explore" ? "text-[var(--brand-teal)]" : "text-slate-400"
                }`}
              >
                {`${o.pct}%`}
                <span className="sr-only">{` (${o.count} leaders)`}</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-navy-1" aria-hidden="true">
              <div
                className={`h-full rounded-full ${fill} transition-[width] duration-500 ease-out motion-reduce:transition-none`}
                style={{ width: entered ? `${o.pct}%` : "0%" }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** One question card used by How You Compare and Explore the Data. */
export function QuestionCard({
  q,
  floor,
  emphasis,
  showMine,
}: {
  q: LeaderQuestion
  floor: number
  emphasis: "compare" | "explore"
  showMine: boolean
}) {
  const mine = showMine ? q.mine : []
  const open = !q.locked && Array.isArray(q.options)
  return (
    <LeaderCard title={q.question}>
      {open ? (
        <>
          <AnswerBarList options={q.options!} mine={mine} label={q.question} emphasis={emphasis} />
          <LeaderFooter base={q.base} multi={q.answer_type === "multi"} />
        </>
      ) : (
        <div className="flex flex-col gap-3">
          {mine.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-400">Your answer</span>
              <div className="flex flex-wrap gap-1.5">
                {mine.map((m) => (
                  <Chip key={m} highlight>
                    {m}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          <LeaderFloorState base={q.base} floor={floor} compact={emphasis === "explore"} />
          {emphasis === "explore" && (
            <p className="text-xs text-slate-400 tabular-nums">{`Opens at ${floor} responses. ${q.base} so far.`}</p>
          )}
        </div>
      )}
    </LeaderCard>
  )
}
