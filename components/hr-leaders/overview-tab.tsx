"use client"

import { Button } from "@/components/ui/button"
import { BarList, Chip } from "@/components/hr-preview/ui"
import {
  computeHighlights,
  findQuestion,
  isOpen,
  sortedOptions,
  type LeaderDashboard,
} from "@/lib/hr-leader-dashboard"
import { LeaderCard, LeaderFloorState, NoLeaderCard } from "./ui"

type Tab = "overview" | "compare" | "explore" | "community"

function AnswerList({ title, items, extra }: { title: string; items: string[]; extra?: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      {items.length === 0 && (!extra || extra.length === 0) ? (
        <p className="text-sm text-slate-500">No answer recorded.</p>
      ) : (
        <>
          {items.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {items.map((item) => (
                <li key={item} className="flex gap-2 text-sm leading-relaxed text-slate-200">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--brand-teal)]" aria-hidden="true" />
                  <span className="text-pretty">{item}</span>
                </li>
              ))}
            </ul>
          )}
          {extra && extra.length > 0 && <p className="text-sm text-slate-300">{extra.join(", ")}</p>}
        </>
      )}
    </div>
  )
}

function Snapshot({ data }: { data: LeaderDashboard }) {
  const mineOf = (key: string) => findQuestion(data.questions, key)?.mine ?? []
  const chips = [data.profile?.industry, data.profile?.size_band, data.profile?.region_group].filter(
    (v): v is string => Boolean(v),
  )
  return (
    <LeaderCard title="Your snapshot">
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Chip key={c}>{c}</Chip>
          ))}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-3">
        <AnswerList title="Your remit" items={mineOf("hr_remit_areas")} extra={mineOf("hr_remit_scope")} />
        <AnswerList title="Your top priorities" items={mineOf("hr_priority_areas")} />
        <AnswerList title="Your biggest pressures" items={mineOf("hr_pressures")} />
      </div>
    </LeaderCard>
  )
}

function AtAGlance({ data, onSelectTab }: { data: LeaderDashboard; onSelectTab: (t: Tab) => void }) {
  const highlights = computeHighlights(data.questions)
  return (
    <LeaderCard title="How you compare at a glance">
      {highlights.length === 0 ? (
        <p className="text-sm text-slate-400">Comparisons appear once questions this leader answered are open.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-700/50">
          {highlights.map((h) => (
            <li key={h.kind} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <p className="text-base font-medium leading-relaxed text-slate-100 text-pretty">{h.text}</p>
              <p className="text-xs text-slate-400 text-pretty">
                {h.question}
                <span className="tabular-nums">{` · base ${h.base}`}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button variant="outline" size="sm" className="border-slate-600 bg-transparent text-slate-200 hover:bg-slate-700/40 hover:text-slate-100" onClick={() => onSelectTab("compare")}>
          See every comparison
        </Button>
      </div>
    </LeaderCard>
  )
}

function Benchmark({ data }: { data: LeaderDashboard }) {
  const open = data.questions.filter((q) => !q.locked).length
  const soon = data.questions.length - open
  return (
    <LeaderCard title="The benchmark so far">
      <p className="text-3xl font-bold tabular-nums text-slate-100">{`${data.leaders} HR leaders`}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
        <span className="text-[var(--brand-teal)]">{`${open} questions open`}</span>
        <span className="text-slate-400">{`${soon} opening soon`}</span>
      </div>
      <p className="text-sm leading-relaxed text-slate-400 text-pretty">
        {`Peer figures appear once a question has ${data.floor} or more responses.`}
      </p>
    </LeaderCard>
  )
}

function PeersFeeling({ data, onSelectTab }: { data: LeaderDashboard; onSelectTab: (t: Tab) => void }) {
  const q = findQuestion(data.questions, "hr_pressures")
  return (
    <LeaderCard title="What peers are feeling">
      {!q ? (
        <p className="text-sm text-slate-400">This question is not in the benchmark yet.</p>
      ) : isOpen(q) ? (
        <>
          <BarList
            bars={sortedOptions(q.options)
              .slice(0, 3)
              .map((o) => ({ label: o.option, count: o.count, pct: o.pct }))}
            label={q.question}
          />
          <p className="text-xs text-slate-400 tabular-nums">{`base ${q.base}`}</p>
        </>
      ) : (
        <LeaderFloorState base={q.base} floor={data.floor} compact />
      )}
      <div>
        <Button variant="outline" size="sm" className="border-slate-600 bg-transparent text-slate-200 hover:bg-slate-700/40 hover:text-slate-100" onClick={() => onSelectTab("explore")}>
          Explore the data
        </Button>
      </div>
    </LeaderCard>
  )
}

export function OverviewTab({ data, onSelectTab }: { data: LeaderDashboard; onSelectTab: (t: Tab) => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-6">
        {data.has_response ? (
          <>
            <Snapshot data={data} />
            <AtAGlance data={data} onSelectTab={onSelectTab} />
          </>
        ) : (
          <NoLeaderCard />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <Benchmark data={data} />
        <PeersFeeling data={data} onSelectTab={onSelectTab} />
        <LeaderCard>
          <p className="text-sm font-semibold text-slate-100">Community, coming soon.</p>
          <p className="text-sm leading-relaxed text-slate-400 text-pretty">
            Put a question to fellow HR leaders and see how they answer.
          </p>
        </LeaderCard>
      </div>
    </div>
  )
}
