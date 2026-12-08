"use client"

import { useId, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import type { DetailGroup, NotReviewingRow, PipelineRow } from "@/lib/hr-vendor-data"
import { cn } from "@/lib/utils"
import {
  CARD_CLASS,
  CARD_HOVER_SHADOW,
  CARD_OPEN_SHADOW,
  Chip,
  FOCUS_RING,
  NOT_REVIEWING_STRIP,
  STAGE_STRIP,
  StagePill,
} from "./ui"

type CardRow = PipelineRow | NotReviewingRow

function isPipelineRow(row: CardRow): row is PipelineRow {
  return "stage" in row
}

const SINGLE_VALUE_GROUPS = new Set(["Budget direction", "Scope of role"])

function DetailBlock({ group, layout = "chips" }: { group: DetailGroup; layout?: "chips" | "list" }) {
  const single = SINGLE_VALUE_GROUPS.has(group.title)
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{group.title}</h4>
      {group.heading && <p className="text-xs font-medium text-slate-200">{group.heading}</p>}
      {group.sections?.map((section) => (
        <div key={section.heading} className="flex flex-col gap-1.5">
          <p className="text-xs text-slate-300">{section.heading}</p>
          <ChipList items={section.items} />
        </div>
      ))}
      {group.items.length === 0 ? null : single ? (
        <p className="text-xs leading-relaxed text-slate-300 text-pretty">{group.items.join(", ")}</p>
      ) : layout === "list" ? (
        <ul className="flex list-disc flex-col gap-1 pl-4 marker:text-slate-600">
          {group.items.map((item) => (
            <li key={item} className="text-xs leading-relaxed text-slate-300 text-pretty">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <ChipList items={group.items} />
      )}
    </div>
  )
}

function ChipList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-full border border-slate-600/60 bg-slate-700/30 px-2 py-0.5 text-[11px] text-slate-300"
        >
          {item}
        </li>
      ))}
    </ul>
  )
}

function WorkshopButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" className="w-full text-xs sm:w-auto">
          Request a workshop
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm border-slate-600 bg-brand-navy-2 text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-slate-50">Request a workshop</DialogTitle>
          <DialogDescription className="leading-relaxed text-slate-300">
            Workshop requests are available to members. The organization stays anonymous until it accepts.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function IntroductionButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" className="w-full text-xs sm:w-auto">
          Request an introduction
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm border-slate-600 bg-brand-navy-2 text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-slate-50">Request an introduction</DialogTitle>
          <DialogDescription className="leading-relaxed text-slate-300">
            Introductions are available to members. This leader has not said they are reviewing providers, so our team
            makes the approach on your behalf. The organization stays anonymous until it accepts.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PipelineCard({ row, highlight, open, onToggle }: {
  row: CardRow
  highlight: Set<string>
  open: boolean
  onToggle: () => void
}) {
  const panelId = useId()
  const pipeline = isPipelineRow(row)

  return (
    <li
      className={cn(
        CARD_CLASS,
        "relative overflow-hidden p-0 transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-[box-shadow,border-color]",
        open
          ? `border-brand-teal ${CARD_OPEN_SHADOW}`
          : `${CARD_HOVER_SHADOW} hover:-translate-y-0.5 motion-reduce:hover:translate-y-0`,
      )}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${pipeline ? STAGE_STRIP[row.stage] : NOT_REVIEWING_STRIP}`}
      />
      {/* The whole collapsed card is a mouse/touch target; the button below provides keyboard and screen reader access. */}
      <div
        onClick={open ? undefined : onToggle}
        className={`flex w-full min-w-0 flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center ${
          open ? "" : "cursor-pointer hover:bg-brand-navy-1/40"
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {pipeline ? (
              <>
                <StagePill stage={row.stage} />
                {row.timing && (
                  <span className="text-xs font-medium text-slate-200">{`Decision: ${row.timing}`}</span>
                )}
              </>
            ) : (
              <>
                <span className="inline-flex shrink-0 items-center rounded-full border border-indigo-300/40 bg-indigo-300/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-100">
                  No review planned
                </span>
                {row.budget && (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-slate-600 bg-slate-700/30 px-2.5 py-0.5 text-xs font-medium text-slate-200">
                    {`Budget: ${row.budget}`}
                  </span>
                )}
              </>
            )}
            {row.isNew && (
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-200">New</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-xs font-medium text-slate-400">{pipeline ? "Reviewing:" : "Priorities:"}</span>
            {(pipeline ? row.reviewAreas : row.priorities).map((a) => (
              <Chip key={a} highlight={highlight.has(a)}>
                {a}
              </Chip>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-slate-400 text-pretty">{row.summary}</p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
          aria-expanded={open}
          aria-controls={panelId}
          className={`inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border-2 px-3 text-xs font-semibold transition-colors sm:w-auto ${FOCUS_RING} ${
            open
              ? "border-[var(--brand-teal)] bg-transparent text-teal-200 hover:bg-[var(--brand-teal)]/10"
              : "border-[var(--brand-teal)] bg-[var(--brand-teal)] text-brand-navy hover:bg-teal-400"
          }`}
        >
          {open ? "Hide details" : "View details"}
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-4 border-t border-slate-700/50 px-4 pb-4 pt-4">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              {row.detail.map((g) => (
                <DetailBlock key={g.title} group={g} />
              ))}
            </div>

            {row.specialist && (
              <section className="flex flex-col gap-3 rounded-lg border border-l-4 border-[var(--brand-teal)]/25 border-l-[var(--brand-teal)] bg-[var(--brand-teal)]/[0.08] p-3 sm:p-4">
                <h4 className="text-xs font-semibold text-slate-100 text-pretty">{row.specialist.title}</h4>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {row.specialist.groups.map((g) => (
                    <DetailBlock key={g.title} group={g} layout="list" />
                  ))}
                </div>
              </section>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-700/50 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-relaxed text-slate-500 text-pretty">
                {`Contributed ${row.contributed} via ${row.contributedAt} · Ref ${row.id}`}
              </p>
              {pipeline ? <WorkshopButton /> : <IntroductionButton />}
            </div>
          </div>
        </div>
      </div>
    </li>
  )
}

export function PipelineList({ rows, highlight, label }: {
  rows: CardRow[]
  highlight: string[]
  label: string
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const highlightSet = new Set(highlight)
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {rows.map((row) => (
        <PipelineCard
          key={row.id}
          row={row}
          highlight={highlightSet}
          open={openId === row.id}
          onToggle={() => setOpenId((cur) => (cur === row.id ? null : row.id))}
        />
      ))}
    </ul>
  )
}
