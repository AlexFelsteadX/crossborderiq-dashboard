"use client"

import { useEffect, useState, type ReactNode } from "react"
import { FLOOR, type Bar, type StageName } from "@/lib/hr-vendor-data"

export const SURFACE_BORDER = "border-slate-700/50"

export const CARD_CLASS = `min-w-0 rounded-2xl border ${SURFACE_BORDER} bg-brand-navy-2 p-5 shadow-[0_1px_2px_rgb(0_0_0_/_0.25),0_6px_16px_-8px_rgb(0_0_0_/_0.5)]`

export const CARD_HOVER_SHADOW = "hover:shadow-[0_2px_4px_rgb(0_0_0_/_0.3),0_14px_28px_-10px_rgb(0_0_0_/_0.6)]"

export const CARD_OPEN_SHADOW =
  "shadow-[0_4px_8px_rgb(0_0_0_/_0.35),0_20px_44px_-12px_rgb(0_0_0_/_0.75),0_0_36px_-10px_rgb(var(--brand-teal-rgb)_/_0.35)]"

export const STAGE_STRIP: Record<StageName, string> = {
  "Review underway": "bg-brand-teal",
  "Review planned": "bg-sky-400",
  "Being considered": "bg-slate-500",
}

export const NOT_REVIEWING_STRIP = "bg-indigo-300/60"

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy"

export const MULTI_NOTE = "Leaders could choose more than one answer."

export function useEntered() {
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [])
  return entered
}

export function SectionHeading({ id, title, description, action }: {
  id: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-xl font-semibold tracking-tight text-slate-100 text-balance">
          {title}
        </h2>
        {description && <p className="text-sm leading-relaxed text-slate-400 text-pretty">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Panel({ title, children, footer, className = "" }: {
  title: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <section className={`${CARD_CLASS} flex flex-col gap-4 ${className}`}>
      <h3 className="text-sm font-semibold text-slate-100 text-pretty">{title}</h3>
      <div className="flex-1">{children}</div>
      {footer}
    </section>
  )
}

export function BaseText({ base }: { base: number }) {
  return <span className="text-xs text-slate-400 tabular-nums">{`base ${base}`}</span>
}

export function PanelFooter({ base, multi }: { base: number; multi?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <BaseText base={base} />
      {multi && <span className="text-xs text-slate-400">{MULTI_NOTE}</span>}
    </div>
  )
}

export function FloorState({ base, compact = false }: { base: number; compact?: boolean }) {
  const progress = Math.min(100, (base / FLOOR) * 100)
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
        <span className="text-xs text-slate-400 tabular-nums">{`${base} of ${FLOOR}`}</span>
      </div>
    </div>
  )
}

export function BarList({ bars, label }: { bars: Bar[]; label: string }) {
  const entered = useEntered()
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {bars.map((b) => (
        <li key={b.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm leading-snug text-slate-200 text-pretty">{b.label}</span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--brand-teal)]">
              {`${b.pct}%`}
              <span className="sr-only">{` (${b.count} organizations)`}</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-brand-navy-1" aria-hidden="true">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-[var(--brand-teal)] transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: entered ? `${b.pct}%` : "0%" }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

const STAGE_STYLES: Record<StageName, string> = {
  "Review underway": "border-[var(--brand-teal)]/50 bg-[var(--brand-teal)]/15 text-teal-200",
  "Review planned": "border-sky-400/50 bg-sky-400/15 text-sky-200",
  "Being considered": "border-slate-500/60 bg-slate-500/15 text-slate-300",
}

export function StagePill({ stage }: { stage: StageName }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STAGE_STYLES[stage]}`}
    >
      {stage}
    </span>
  )
}

export function Chip({ children, highlight = false }: { children: ReactNode; highlight?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs ${
        highlight
          ? "border-[var(--brand-teal)]/60 bg-[var(--brand-teal)]/15 font-semibold text-teal-100"
          : "border-slate-700 bg-brand-navy-1 text-slate-300"
      }`}
    >
      {children}
    </span>
  )
}
