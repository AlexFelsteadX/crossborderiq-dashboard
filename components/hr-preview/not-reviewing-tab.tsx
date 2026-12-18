"use client"

import { useMemo, useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getNotReviewing, serviceLabels, type NotReviewingSort, type OrgSet } from "@/lib/hr-vendor-data"
import { ClearFiltersLink } from "./filter-bar"
import { PipelineList } from "./pipeline-list"
import { FOCUS_RING, SectionHeading } from "./ui"

const PAGE_SIZE = 10

const SORTS: { value: NotReviewingSort; label: string }[] = [
  { value: "budget", label: "Budget direction" },
  { value: "newest", label: "Newest" },
]

export function NotReviewingTab({ orgs, services, onClearFilters }: {
  orgs: OrgSet
  services: string[]
  onClearFilters: () => void
}) {
  const [sort, setSort] = useState<NotReviewingSort>("budget")
  const rows = useMemo(() => getNotReviewing(orgs, { services, sort }), [orgs, services, sort])
  const highlight = useMemo(() => serviceLabels(services), [services])

  const [visible, setVisible] = useState(PAGE_SIZE)
  const [prevRows, setPrevRows] = useState(rows)
  if (prevRows !== rows) {
    setPrevRows(rows)
    setVisible(PAGE_SIZE)
  }
  const shown = Math.min(visible, rows.length)
  const remaining = rows.length - shown

  return (
    <section aria-labelledby="not-reviewing-heading" className="flex flex-col gap-5">
      <SectionHeading
        id="not-reviewing-heading"
        title="Related buyer priorities"
        description="Organizations with no provider review planned. See what they are prioritizing, the pressures they report and the outcomes they want."
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-end">
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor="not-reviewing-sort" className="text-sm text-slate-400">
            Sort
          </label>
          <Select value={sort} onValueChange={(v) => setSort(v as NotReviewingSort)}>
            <SelectTrigger
              id="not-reviewing-sort"
              className={`h-9 w-44 border-slate-600 bg-brand-navy-3 text-sm text-slate-100 ${FOCUS_RING}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-slate-600 bg-brand-navy-2 text-slate-100">
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {rows.length > 0 ? (
        <>
          <PipelineList rows={rows.slice(0, shown)} highlight={highlight} label="Related buyer priorities" />
          <div className="flex flex-col items-center gap-3 pt-2">
            {remaining > 0 ? (
              <>
                <p className="text-sm text-slate-400 tabular-nums" aria-live="polite">
                  {`Showing ${shown} of ${rows.length} leaders`}
                </p>
                <button
                  type="button"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  className={`inline-flex h-10 items-center justify-center rounded-lg border-2 border-[var(--brand-teal)] px-5 text-sm font-semibold text-teal-200 transition-colors hover:bg-[var(--brand-teal)]/10 ${FOCUS_RING}`}
                >
                  {`Show ${Math.min(PAGE_SIZE, remaining)} more`}
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-400 tabular-nums" aria-live="polite">
                {`All ${rows.length} ${rows.length === 1 ? "leader" : "leaders"} shown`}
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-700 px-4 py-10 text-center">
          <p className="text-sm text-slate-300">No leaders match these filters.</p>
          <ClearFiltersLink onClear={onClearFilters} />
        </div>
      )}
    </section>
  )
}
