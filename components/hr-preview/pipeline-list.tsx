"use client"

import { useId, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PipelineRow } from "@/lib/hr-vendor-data"
import { CARD_CLASS, Chip, FOCUS_RING, StagePill } from "./ui"

function DetailGroup({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item} className="text-sm leading-relaxed text-slate-200 text-pretty">
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

function PipelineCard({ row, highlight, open, onToggle }: {
  row: PipelineRow
  highlight: string | null
  open: boolean
  onToggle: () => void
}) {
  const panelId = useId()
  const workshopHelpId = useId()

  return (
    <li className={`${CARD_CLASS} p-0 transition-colors ${open ? "border-[var(--brand-teal)]/50" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={`flex w-full min-w-0 items-start gap-3 rounded-2xl p-4 text-left hover:bg-brand-navy-1/40 sm:p-5 ${FOCUS_RING}`}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <StagePill stage={row.stage} />
            {row.timing && (
              <span className="text-xs font-medium text-slate-200">{`Decision: ${row.timing}`}</span>
            )}
            {row.isNew && (
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-200">New</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {row.reviewAreas.map((a) => (
              <Chip key={a} highlight={a === highlight}>
                {a}
              </Chip>
            ))}
          </div>
          <p className="text-xs text-slate-400">{`${row.industryGroup} · ${row.hqCountry} · ${row.sizeBand} employees`}</p>
        </div>
        <ChevronDown
          className={`mt-1 h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-5 border-t border-slate-800 px-4 pb-5 pt-4 sm:px-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {row.detail.map((g) => (
                <DetailGroup key={g.title} title={g.title} items={g.items} />
              ))}
            </div>

            {row.specialist && (
              <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-brand-navy-1/50 p-4">
                <h4 className="text-sm font-semibold text-slate-100">{row.specialist.title}</h4>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {row.specialist.groups.map((g) => (
                    <DetailGroup key={g.title} title={g.title} items={g.items} />
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-400">
                {`Contributed ${row.contributed} via ${row.contributedAt} · Ref ${row.id}`}
              </p>
              <div className="flex flex-col gap-1 sm:items-end">
                <Button type="button" disabled aria-describedby={workshopHelpId} className="w-full sm:w-auto">
                  Request a workshop
                </Button>
                <p id={workshopHelpId} className="text-xs text-slate-400 sm:text-right">
                  Available to members. The organization stays anonymous until it accepts.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}

export function PipelineList({ rows, highlight, label }: {
  rows: PipelineRow[]
  highlight: string | null
  label: string
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {rows.map((row) => (
        <PipelineCard
          key={row.id}
          row={row}
          highlight={highlight}
          open={openId === row.id}
          onToggle={() => setOpenId((cur) => (cur === row.id ? null : row.id))}
        />
      ))}
    </ul>
  )
}
