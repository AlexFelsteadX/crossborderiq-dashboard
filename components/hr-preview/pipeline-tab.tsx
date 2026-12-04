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
  type StageName,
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

const STAGE_SELECTED: Record<StageName, string> = {
  "Review underway": "border-brand-teal bg-brand-teal text-brand-navy",
  "Review planned": "border-sky-400 bg-sky-400 text-brand-navy",
  "Being considered": "border-slate-500 bg-slate-500 text-slate-50",
}

const STAGE_BUTTON = `inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${FOCUS_RING}`
const STAGE_IDLE = "border-slate-700 bg-brand-navy-2 text-slate-200 hover:border-slate-500 hover:bg-brand-navy-1"

function StageButton({ label, count, selected, selectedClass, marker, onClick }: {
  label: string
  count: number
  selected: boolean
  selectedClass: string
  marker?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`${STAGE_BUTTON} ${selected ? selectedClass : STAGE_IDLE}`}
    >
      {marker && (
        <span aria-hidden="true" className={`h-3 w-1 rounded-full ${selected ? "bg-current opacity-60" : marker}`} />
      )}
      <span>{label}</span>
      <span className="font-semibold tabular-nums">{count}</span>
    </button>
  )
}

function PipelineEmpty({ onClear }: { onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-700 px-4 py-10 text-center">
      <p className="text-sm text-slate-300">No organizations match these filters yet.</p>
      <ClearFiltersLink onClear={onClear} />
    </div>
  )
}

export function PipelineTab({ orgs, services, stage, onStageChange, onClearFilters }: {
  orgs: OrgSet
  services: string[]
  stage: StageName | null
  onStageChange: (stage: StageName | null) => void
  onClearFilters: () => void
}) {
  const [sort, setSort] = useState<PipelineSort>("stage")
  const allRows = useMemo(() => getPipeline(orgs, { services, sort }), [orgs, services, sort])
  const rows = useMemo(() => (stage ? allRows.filter((r) => r.stage === stage) : allRows), [allRows, stage])
  const highlight = useMemo(() => serviceLabels(services), [services])
  const counts = getStageCounts(allRows)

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
        <div role="group" aria-label="Filter by stage" className="flex flex-wrap gap-2">
          <StageButton
            label="All stages"
            count={allRows.length}
            selected={stage === null}
            selectedClass="border-slate-200 bg-slate-100 text-brand-navy"
            onClick={() => onStageChange(null)}
          />
          {STAGE_NAMES.map((s) => (
            <StageButton
              key={s}
              label={s}
              count={counts[s]}
              selected={stage === s}
              selectedClass={STAGE_SELECTED[s]}
              marker={STAGE_STRIP[s]}
              onClick={() => onStageChange(stage === s ? null : s)}
            />
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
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
