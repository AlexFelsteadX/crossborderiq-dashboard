"use client"

import { X } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FILTER_LABELS, getFilterOptions, type FilterKey, type Filters } from "@/lib/hr-vendor-data"
import { FOCUS_RING } from "./ui"

const FILTER_KEYS: FilterKey[] = ["region", "size", "priority", "aiStage"]
const OPTIONS = getFilterOptions()
const ALL = "__all"

export function FilterBar({ filters, onChange, onClear, shown, total }: {
  filters: Filters
  onChange: (key: FilterKey, value: string | null) => void
  onClear: () => void
  shown: number
  total: number
}) {
  const active = FILTER_KEYS.filter((k) => filters[k])

  return (
    <div className="sticky top-16 z-40 -mx-4 border-b border-primary/20 bg-brand-navy/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
          {FILTER_KEYS.map((key) => (
            <div key={key} className="flex min-w-0 flex-col gap-1">
              <label
                htmlFor={`filter-${key}`}
                className="text-xs font-semibold uppercase tracking-wide text-slate-400"
              >
                {FILTER_LABELS[key]}
              </label>
              <Select value={filters[key] ?? ALL} onValueChange={(v) => onChange(key, v === ALL ? null : v)}>
                <SelectTrigger
                  id={`filter-${key}`}
                  className={`h-10 w-full min-w-0 border-slate-600 bg-brand-navy-3 text-sm text-slate-100 ${FOCUS_RING}`}
                >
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
          {active.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key, null)}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--brand-teal)]/40 bg-[var(--brand-teal)]/10 py-0.5 pl-2.5 pr-1.5 text-xs text-teal-100 hover:bg-[var(--brand-teal)]/20 ${FOCUS_RING}`}
              aria-label={`Remove filter ${FILTER_LABELS[key]}: ${filters[key]}`}
            >
              <span className="truncate">{`${FILTER_LABELS[key]}: ${filters[key]}`}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {active.length > 0 && <ClearFiltersLink onClear={onClear} />}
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
