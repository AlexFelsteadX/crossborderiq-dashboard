"use client"

import { getMarketInsights, type OrgSet, type Tally } from "@/lib/hr-vendor-data"
import { BaseText, CARD_CLASS, FloorState, MULTI_NOTE, PanelFooter, SectionHeading, useEntered } from "./ui"

function RankedList({ title, tally }: { title: string; tally: Tally }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      {tally.meetsFloor ? (
        <>
          <ol className="flex flex-col gap-2">
            {tally.bars.map((b, i) => (
              <li key={b.label} className="flex items-baseline gap-3">
                <span className="w-5 shrink-0 text-xs text-slate-500 tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm leading-snug text-slate-200 text-pretty">{b.label}</span>
                <span className="shrink-0 text-sm font-semibold text-[var(--brand-teal)] tabular-nums">
                  {`${b.pct}%`}
                  <span className="sr-only">{` (${b.count} organizations)`}</span>
                </span>
              </li>
            ))}
          </ol>
          <BaseText base={tally.base} />
        </>
      ) : (
        <FloorState base={tally.base} />
      )}
    </div>
  )
}

const AI_COLORS = ["bg-[var(--brand-teal)]", "bg-primary", "bg-slate-500", "bg-slate-700"]

function AiStackedBar({ tally }: { tally: Tally }) {
  const entered = useEntered()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-brand-navy-1" aria-hidden="true">
        {tally.bars.map((b, i) => (
          <div
            key={b.label}
            className={`${AI_COLORS[i]} h-full transition-[width] duration-500 ease-out motion-reduce:transition-none`}
            style={{ width: entered ? `${b.pct}%` : "0%" }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="AI stage">
        {tally.bars.map((b, i) => (
          <li key={b.label} className="flex items-start gap-2">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm ${AI_COLORS[i]}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 text-sm leading-snug text-slate-200 text-pretty">{b.label}</span>
            <span className="shrink-0 text-sm font-semibold text-slate-100 tabular-nums">
              {`${b.pct}%`}
              <span className="sr-only">{` (${b.count} organizations)`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MarketInsights({ orgs, servicesSelected }: { orgs: OrgSet; servicesSelected: boolean }) {
  const insights = getMarketInsights(orgs)

  return (
    <section aria-labelledby="insights-heading" className="flex flex-col gap-6">
      <SectionHeading
        id="insights-heading"
        title="Market insights"
        description={
          servicesSelected
            ? "Across organizations in the current filters that chose any of your services as a priority."
            : "Across all organizations in the current filters."
        }
      />

      <div className={`${CARD_CLASS} flex flex-col gap-4`}>
        <h3 className="text-base font-semibold text-slate-100">What is on their mind</h3>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <RankedList title="Pressures" tally={insights.pressures} />
          <RankedList title="Outcomes they want" tally={insights.outcomes} />
        </div>
        <p className="text-xs text-slate-400">{`Top five answers. ${MULTI_NOTE}`}</p>
      </div>

      <div className={`${CARD_CLASS} flex flex-col gap-4`}>
        <h3 className="text-base font-semibold text-slate-100">AI</h3>
        {insights.aiStages.meetsFloor ? (
          <>
            <AiStackedBar tally={insights.aiStages} />
            <PanelFooter base={insights.aiStages.base} />
          </>
        ) : (
          <FloorState base={insights.aiStages.base} />
        )}
      </div>

      <div className={`${CARD_CLASS} flex flex-col gap-4`}>
        <h3 className="text-base font-semibold text-slate-100">What is already in place</h3>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <RankedList title="Technology in place" tally={insights.tech} />
          <RankedList title="External providers" tally={insights.providers} />
        </div>
        <p className="text-xs text-slate-400">{`Ten most common answers. ${MULTI_NOTE}`}</p>
      </div>
    </section>
  )
}
