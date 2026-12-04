"use client"

import { useMemo, useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  STAGE_NAMES,
  getPipeline,
  getStageCounts,
  serviceLabels,
  type OrgSet,
  type PipelineSort,
} from "@/lib/hr-vendor-data"
import { ClearFiltersLink } from "./filter-bar"
import { PipelineList } from "./pipeline-list"
import { FOCUS_RING, STAGE_STRIP, SectionHeading } from "./ui"

const PAGE_SIZE = 10

const SORTS: { value: PipelineSort; label: string }[] = [
  { value: "stage", label: "Stage" },
  { value: "timing", label: "Decision timing" },
  { value: "newest", label: "Newest" },
]

function PipelineEmpty({ onClear }: { onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-700 px-4 py-10 text-center">
      <p className="text-sm text-slate-300">No organizations match these filters yet.</p>
      <ClearFiltersLink onClear={onClear} />
    </div>
  )
}

export function PipelineTab({ orgs, services, onClearFilters }: {
  orgs: OrgSet
  services: string[]
  onClearFilters: () => void
}) {
  const [sort, setSort] = useState<PipelineSort>("stage")
  const rows = useMemo(() => getPipeline(orgs, { services, sort }), [orgs, services, sort])
  const highlight = useMemo(() => serviceLabels(services), [services])
  const counts = getStageCounts(rows)

  const [visible, setVisible] = useState(PAGE_SIZE)
  const [prevRows, setPrevRows] = useState(rows)
  if (prevRows !== rows) {
    setPrevRows(rows)
    setVisible(PAGE_SIZE)
  }
  const shown = Math.min(visible, rows.length)
  const remaining = rows.length - shown

  return (
    <section aria-labelledby="pipeline-heading" className="flex flex-col gap-5">
      <SectionHeading
        id="pipeline-heading"
        title="Review pipeline"
        description="Organizations with a provider review underway, planned or being considered. Open a card for the detail."
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <dl className="flex flex-wrap gap-x-6 gap-y-2">
          {STAGE_NAMES.map((s) => (
            <div key={s} className="flex items-baseline gap-2">
              <dt className="inline-flex items-center gap-2 text-sm text-slate-400">
                <span aria-hidden="true" className={`h-3 w-1 rounded-full ${STAGE_STRIP[s]}`} />
                {s}
              </dt>
              <dd className="text-lg font-semibold text-slate-50 tabular-nums">{counts[s]}</dd>
            </div>
          ))}
        </dl>

        <div className="flex items-center gap-2">
          <label htmlFor="pipeline-sort" className="text-sm text-slate-400">
            Sort
          </label>
          <Select value={sort} onValueChange={(v) => setSort(v as PipelineSort)}>
            <SelectTrigger
              id="pipeline-sort"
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
          <PipelineList rows={rows.slice(0, shown)} highlight={highlight} label="Review pipeline" />
          <div className="flex flex-col items-center gap-3 pt-2">
            {remaining > 0 ? (
              <>
                <p className="text-sm text-slate-400 tabular-nums" aria-live="polite">
                  {`Showing ${shown} of ${rows.length} opportunities`}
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
                {`All ${rows.length} ${rows.length === 1 ? "opportunity" : "opportunities"} shown`}
              </p>
            )}
          </div>
        </>
      ) : (
        <PipelineEmpty onClear={onClearFilters} />
      )}
    </section>
  )
}
