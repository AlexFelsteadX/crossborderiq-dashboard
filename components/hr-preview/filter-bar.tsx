"use client"

import { useEffect, useState } from "react"
import { ChevronDown, X } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  FILTER_LABELS,
  getAreas,
  getFilterOptions,
  type Filters,
  type SingleFilterKey,
} from "@/lib/hr-vendor-data"
import { FOCUS_RING } from "./ui"

const SINGLE_KEYS: SingleFilterKey[] = ["priority", "region", "size", "aiStage"]
const OPTIONS = getFilterOptions()
const AREAS = getAreas()
const ALL = "__all"
const LABEL_CLASS = "text-xs font-semibold uppercase tracking-wide text-slate-400"
const TRIGGER_CLASS = `h-10 w-full min-w-0 border-slate-600 bg-brand-navy-3 text-sm text-slate-100 ${FOCUS_RING}`
const CHIP_CLASS = `inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--brand-teal)]/40 bg-[var(--brand-teal)]/10 py-0.5 pl-2.5 pr-1.5 text-xs text-teal-100 hover:bg-[var(--brand-teal)]/20 ${FOCUS_RING}`

function ServicesFilter({ selected, onChange }: { selected: string[]; onChange: (slugs: string[]) => void }) {
  const summary =
    selected.length === 0
      ? "All services"
      : selected.length === 1
        ? AREAS.find((a) => a.slug === selected[0])?.label
        : `${selected.length} services selected`

  function toggle(slug: string, checked: boolean) {
    onChange(checked ? [...selected, slug] : selected.filter((s) => s !== slug))
  }

  return (
    <div className="col-span-2 flex min-w-0 flex-col gap-1 lg:col-span-1">
      <span id="filter-services-label" className={LABEL_CLASS}>
        {FILTER_LABELS.services}
      </span>
      <Popover>
        <PopoverTrigger
          aria-labelledby="filter-services-label filter-services-value"
          className={`flex items-center justify-between gap-2 rounded-md border px-3 ${TRIGGER_CLASS}`}
        >
          <span id="filter-services-value" className="truncate">
            {summary}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[min(22rem,calc(100vw-2rem))] border-slate-600 bg-brand-navy-2 p-2 text-slate-100"
        >
          <fieldset className="flex flex-col">
            <legend className="sr-only">{FILTER_LABELS.services}</legend>
            <div className="flex max-h-80 flex-col overflow-y-auto">
              {AREAS.map((a) => {
                const id = `service-${a.slug}`
                return (
                  <label
                    key={a.slug}
                    htmlFor={id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-2 text-sm leading-snug hover:bg-brand-navy-1"
                  >
                    <Checkbox
                      id={id}
                      checked={selected.includes(a.slug)}
                      onCheckedChange={(c) => toggle(a.slug, c === true)}
                      className="mt-0.5 border-slate-500"
                    />
                    <span className="text-pretty">{a.label}</span>
                  </label>
                )
              })}
            </div>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className={`mt-1 self-start rounded px-2 py-1 text-sm font-medium text-[var(--brand-teal)] hover:underline ${FOCUS_RING}`}
              >
                All services
              </button>
            )}
          </fieldset>
        </PopoverContent>
      </Popover>
    </div>
  )
}

export function FilterBar({ filters, onServicesChange, onChange, onClear, shown, total, stageActive = false }: {
  filters: Filters
  onServicesChange: (slugs: string[]) => void
  onChange: (key: SingleFilterKey, value: string | null) => void
  onClear: () => void
  shown: number
  total: number
  stageActive?: boolean
}) {
  const active = SINGLE_KEYS.filter((k) => filters[k])
  const hasAny = active.length > 0 || filters.services.length > 0 || stageActive
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])

  return (
    <div
      className={`sticky top-16 z-40 -mx-4 border-y border-slate-700/50 bg-brand-navy-2/95 px-4 py-3 backdrop-blur-sm transition-shadow duration-200 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 ${
        scrolled ? "shadow-[0_10px_24px_-12px_rgb(0_0_0_/_0.8)]" : ""
      }`}
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5 lg:gap-3">
          <ServicesFilter selected={filters.services} onChange={onServicesChange} />
          {SINGLE_KEYS.map((key) => (
            <div key={key} className="flex min-w-0 flex-col gap-1">
              <label htmlFor={`filter-${key}`} className={LABEL_CLASS}>
                {FILTER_LABELS[key]}
              </label>
              <Select value={filters[key] ?? ALL} onValueChange={(v) => onChange(key, v === ALL ? null : v)}>
                <SelectTrigger id={`filter-${key}`} className={TRIGGER_CLASS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-80 border-slate-600 bg-brand-navy-2 text-slate-100">
                  <SelectItem value={ALL}>All</SelectItem>
                  {OPTIONS[key].map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        <div className="flex min-h-7 flex-wrap items-center gap-2">
          <p className="mr-2 text-sm text-slate-300 tabular-nums" aria-live="polite">
            {`Showing ${shown} of ${total} organizations`}
          </p>
          {filters.services.map((slug) => {
            const label = AREAS.find((a) => a.slug === slug)?.label ?? slug
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onServicesChange(filters.services.filter((s) => s !== slug))}
                className={CHIP_CLASS}
                aria-label={`Remove service ${label}`}
              >
                <span className="truncate">{`Service: ${label}`}</span>
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            )
          })}
          {active.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key, null)}
              className={CHIP_CLASS}
              aria-label={`Remove filter ${FILTER_LABELS[key]}: ${filters[key]}`}
            >
              <span className="truncate">{`${FILTER_LABELS[key]}: ${filters[key]}`}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {hasAny && <ClearFiltersLink onClear={onClear} />}
        </div>
      </div>
    </div>
  )
}

export function ClearFiltersLink({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className={`rounded text-sm font-medium text-[var(--brand-teal)] underline-offset-4 hover:underline ${FOCUS_RING}`}
    >
      Clear filters
    </button>
  )
}
