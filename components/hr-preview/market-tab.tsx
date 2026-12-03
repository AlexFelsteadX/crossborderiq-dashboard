"use client"

import { ArrowRight } from "lucide-react"
import {
  getAiProfile,
  getHeadline,
  getInPlace,
  getOnTheirMind,
  getPipeline,
  tallyQuestion,
  type Area,
  type OrgSet,
  type Tally,
} from "@/lib/hr-vendor-data"
import { PipelineList } from "./pipeline-list"
import { PipelineEmpty } from "./pipeline-tab"
import {
  BaseText,
  CARD_CLASS,
  FOCUS_RING,
  FloorState,
  MULTI_NOTE,
  Panel,
  PanelFooter,
  SectionHeading,
  StatFigure,
  TallyPanel,
  useEntered,
} from "./ui"

function RankedList({ title, tally }: { title: string; tally: Tally }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      {tally.meetsFloor ? (
        <ol className="flex flex-col gap-2">
          {tally.bars.map((b, i) => (
            <li key={b.label} className="flex items-baseline gap-3">
              <span className="w-4 shrink-0 text-xs text-slate-500 tabular-nums">{i + 1}</span>
              <span className="flex-1 text-sm leading-snug text-slate-200 text-pretty">{b.label}</span>
              <span className="shrink-0 text-sm font-semibold text-[var(--brand-teal)] tabular-nums">{`${b.pct}%`}</span>
            </li>
          ))}
        </ol>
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
            <span className="flex-1 text-sm leading-snug text-slate-200 text-pretty">{b.label}</span>
            <span className="shrink-0 text-sm font-semibold text-slate-100 tabular-nums">{`${b.pct}%`}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MarketTab({ orgs, area, onSeeAll, onClearFilters }: {
  orgs: OrgSet
  area: Area
  onSeeAll: () => void
  onClearFilters: () => void
}) {
  const headline = getHeadline(orgs, area)
  const top = getPipeline(orgs, { areaLabel: area.label, sort: "stage" }).slice(0, 3)
  const needs = tallyQuestion(orgs, area.keys.needs)
  const invest = tallyQuestion(orgs, area.keys.invest)
  const approach = tallyQuestion(orgs, area.keys.approach)
  const inPlace = getInPlace(orgs, area)
  const mind = getOnTheirMind(orgs, area)
  const ai = getAiProfile(orgs, area)
  const mindBase = mind.pressures.base

  return (
    <div className="flex flex-col gap-10">
      <section aria-label="Headline numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatFigure
          stat={headline.reviewing}
          value={String(headline.reviewing.count)}
          sub={`${headline.reviewing.pct}% of organizations`}
        />
        <StatFigure stat={headline.priority} />
        <StatFigure stat={headline.invest} />
        <StatFigure stat={headline.budget} />
      </section>

      <section aria-labelledby="opps-heading" className="flex flex-col gap-4">
        <SectionHeading
          id="opps-heading"
          title="Open opportunities"
          description="The three most advanced reviews in your category."
          action={
            <button
              type="button"
              onClick={onSeeAll}
              className={`inline-flex items-center gap-1.5 self-start rounded text-sm font-medium text-[var(--brand-teal)] underline-offset-4 hover:underline ${FOCUS_RING}`}
            >
              See all in the pipeline
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        />
        {top.length > 0 ? (
          <PipelineList rows={top} highlight={area.label} label="Open opportunities" />
        ) : (
          <PipelineEmpty onClear={onClearFilters} />
        )}
      </section>

      <section aria-labelledby="needs-heading" className="flex flex-col gap-4">
        <SectionHeading
          id="needs-heading"
          title="Needs and plans"
          description="From leaders who answered the specialist questions for this area."
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TallyPanel title="What they want to fix" tally={needs} />
          <TallyPanel title="What they plan to buy" tally={invest} />
        </div>
        <TallyPanel title="How they work today" tally={approach} />
      </section>

      {inPlace.length > 0 && (
        <section aria-labelledby="inplace-heading" className="flex flex-col gap-4">
          <SectionHeading id="inplace-heading" title="What is already in place" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {inPlace.map((s) => (
              <StatFigure key={s.label} stat={s} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="mind-heading" className="flex flex-col gap-4">
        <SectionHeading
          id="mind-heading"
          title="What is on their mind"
          description="Top five answers from leaders who call your category a top priority."
        />
        <div className={`${CARD_CLASS} flex flex-col gap-4`}>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <RankedList title="Pressures" tally={mind.pressures} />
            <RankedList title="Outcomes they want" tally={mind.outcomes} />
          </div>
          {mind.pressures.meetsFloor && <PanelFooter base={mindBase} multi />}
        </div>
      </section>

      <section aria-labelledby="ai-heading" className="flex flex-col gap-4">
        <SectionHeading id="ai-heading" title="AI" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Panel
            title="AI stage"
            className="lg:col-span-2"
            footer={ai.stages.meetsFloor ? <BaseText base={ai.stages.base} /> : null}
          >
            {ai.stages.meetsFloor ? <AiStackedBar tally={ai.stages} /> : <FloorState base={ai.stages.base} />}
          </Panel>
          {ai.inCategory && <StatFigure stat={ai.inCategory} sub={MULTI_NOTE} />}
        </div>
      </section>
    </div>
  )
}
