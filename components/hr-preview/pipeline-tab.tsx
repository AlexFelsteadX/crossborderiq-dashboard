"use client"

import { useMemo, useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  STAGE_NAMES,
  getPipeline,
  getStageCounts,
  type Area,
  type OrgSet,
  type PipelineSort,
} from "@/lib/hr-vendor-data"
import { ClearFiltersLink } from "./filter-bar"
import { PipelineList } from "./pipeline-list"
import { FOCUS_RING, SectionHeading } from "./ui"

const SORTS: { value: PipelineSort; label: string }[] = [
  { value: "stage", label: "Stage" },
  { value: "timing", label: "Decision timing" },
  { value: "newest", label: "Newest" },
]

export function PipelineEmpty({ onClear }: { onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-700 px-4 py-10 text-center">
      <p className="text-sm text-slate-300">No organizations match these filters yet.</p>
      <ClearFiltersLink onClear={onClear} />
    </div>
  )
}

export function PipelineTab({ orgs, area, onClearFilters }: {
  orgs: OrgSet
  area: Area
  onClearFilters: () => void
}) {
  const [categoryOnly, setCategoryOnly] = useState(true)
  const [sort, setSort] = useState<PipelineSort>("stage")
  const rows = useMemo(
    () => getPipeline(orgs, { areaLabel: categoryOnly ? area.label : null, sort }),
    [orgs, area.label, categoryOnly, sort],
  )
  const counts = getStageCounts(rows)

  return (
    <section aria-labelledby="pipeline-heading" className="flex flex-col gap-5">
      <SectionHeading
        id="pipeline-heading"
        title="Review pipeline"
        description="Organizations reviewing, planning or considering a provider review. Open a card for the detail."
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <dl className="flex flex-wrap gap-x-6 gap-y-2">
          {STAGE_NAMES.map((s) => (
            <div key={s} className="flex items-baseline gap-2">
              <dt className="text-sm text-slate-400">{s}</dt>
              <dd className="text-lg font-semibold text-slate-50 tabular-nums">{counts[s]}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch
              id="category-only"
              checked={categoryOnly}
              onCheckedChange={setCategoryOnly}
              className={FOCUS_RING}
            />
            <label htmlFor="category-only" className="text-sm text-slate-200">
              My category only
            </label>
          </div>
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
      </div>

      {rows.length > 0 ? (
        <PipelineList rows={rows} highlight={area.label} label="Review pipeline" />
      ) : (
        <PipelineEmpty onClear={onClearFilters} />
      )}
    </section>
  )
}
