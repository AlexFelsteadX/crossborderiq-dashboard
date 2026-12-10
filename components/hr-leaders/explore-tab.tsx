"use client"

import { useState } from "react"
import { ChevronDown, Search } from "lucide-react"
import { groupByBlock, type LeaderDashboard, type LeaderQuestion } from "@/lib/hr-leader-dashboard"
import { QuestionCard } from "./ui"

type GroupDef = { id: string; title: string; match: (q: LeaderQuestion) => boolean; strip?: string }

const GROUPS: GroupDef[] = [
  { id: "core", title: "Core questions", match: (q) => q.section === "core" || q.section === "profile" },
  { id: "specialist", title: "Specialist areas", match: (q) => q.section === "specialist", strip: "Specialist: " },
  { id: "local", title: "Local market", match: (q) => q.section === "local_market", strip: "Local market: " },
]

function ExploreGroup({
  def,
  all,
  visible,
  data,
}: {
  def: GroupDef
  all: LeaderQuestion[]
  visible: LeaderQuestion[]
  data: LeaderDashboard
}) {
  const [open, setOpen] = useState(true)
  const openCount = all.filter((q) => !q.locked).length
  const panelId = `explore-group-${def.id}`
  return (
    <section className="flex flex-col gap-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between gap-3 rounded-lg border border-slate-700/50 bg-brand-navy-2/60 px-4 py-3 text-left transition-colors hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-semibold text-slate-100">{def.title}</span>
          <span className="text-sm tabular-nums text-slate-400">{`${openCount} of ${all.length} open`}</span>
        </span>
        <ChevronDown
          className={`size-5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-8">
          {visible.length === 0 ? (
            <p className="text-sm text-slate-400">No questions match your search.</p>
          ) : (
            groupByBlock(visible, def.strip).map((g) => (
              <div key={g.block} className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{g.heading}</h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {g.questions.map((q) => (
                    <QuestionCard
                      key={q.key}
                      q={q}
                      floor={data.floor}
                      emphasis="explore"
                      showMine={data.has_response}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}

export function ExploreTab({ data }: { data: LeaderDashboard }) {
  const [query, setQuery] = useState("")
  const term = query.trim().toLowerCase()

  return (
    <div className="flex flex-col gap-8">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <label htmlFor="explore-search" className="sr-only">
          Search questions
        </label>
        <input
          id="explore-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions"
          className="w-full rounded-lg border border-slate-700 bg-brand-navy-2 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
      </div>
      {GROUPS.map((def) => {
        const all = data.questions.filter(def.match)
        if (all.length === 0) return null
        const visible = term ? all.filter((q) => q.question.toLowerCase().includes(term)) : all
        return <ExploreGroup key={def.id} def={def} all={all} visible={visible} data={data} />
      })}
    </div>
  )
}
