"use client"

import { groupByBlock, type LeaderDashboard } from "@/lib/hr-leader-dashboard"
import { NoLeaderCard, QuestionCard } from "./ui"

export function CompareTab({ data }: { data: LeaderDashboard }) {
  if (!data.has_response) return <NoLeaderCard />

  const answered = data.questions.filter(
    (q) => q.section === "core" && q.key !== "hr_specialist_area" && q.mine.length > 0,
  )
  const groups = groupByBlock(answered)

  if (groups.length === 0) {
    return <p className="text-sm text-slate-400">This leader has no answers to compare yet.</p>
  }

  return (
    <div className="flex flex-col gap-10">
      {groups.map((g) => (
        <section key={g.block} className="flex flex-col gap-4" aria-labelledby={`compare-${g.block}`}>
          <h2 id={`compare-${g.block}`} className="text-lg font-semibold text-slate-100">
            {g.heading}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {g.questions.map((q) => (
              <QuestionCard key={q.key} q={q} floor={data.floor} emphasis="compare" showMine />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
