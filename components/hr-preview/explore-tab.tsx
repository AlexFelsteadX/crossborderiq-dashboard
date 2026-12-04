"use client"

import { useMemo, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { blockNote, getQuestion, getQuestionGroups, tallyQuestion, type OrgSet } from "@/lib/hr-vendor-data"
import { MarketInsights } from "./market-insights"
import { BarList, CARD_CLASS, FOCUS_RING, FloorState, PanelFooter } from "./ui"

const GROUPS = getQuestionGroups()

export function ExploreTab({ orgs, questionKey, onSelect, servicesSelected }: {
  orgs: OrgSet
  questionKey: string
  onSelect: (key: string) => void
  servicesSelected: boolean
}) {
  const [query, setQuery] = useState("")
  const question = getQuestion(questionKey)
  const tally = tallyQuestion(orgs, question.key)
  const note = blockNote(question.block)

  const visibleGroups = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return GROUPS
    return GROUPS.map((g) => ({
      block: g.block,
      questions: g.questions.filter(
        (x) => x.text.toLowerCase().includes(q) || g.block.toLowerCase().includes(q),
      ),
    })).filter((g) => g.questions.length > 0)
  }, [query])

  return (
    <section aria-labelledby="explore-heading" className="flex flex-col gap-5">
      <h2 id="explore-heading" className="sr-only">
        Explore the data
      </h2>

      <div className="flex flex-col gap-1.5 lg:hidden">
        <label htmlFor="question-select" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Question
        </label>
        <select
          id="question-select"
          value={question.key}
          onChange={(e) => onSelect(e.target.value)}
          className={`h-11 w-full rounded-lg border border-slate-600 bg-brand-navy-3 px-3 text-sm text-slate-100 ${FOCUS_RING}`}
        >
          {GROUPS.map((g) => (
            <optgroup key={g.block} label={g.block}>
              {g.questions.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.text}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <nav aria-label="Questions" className={`${CARD_CLASS} hidden flex-col gap-3 p-4 lg:flex`}>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <label htmlFor="question-search" className="sr-only">
              Search questions
            </label>
            <Input
              id="question-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search questions"
              className={`h-10 border-slate-600 bg-brand-navy-3 pl-9 text-sm text-slate-100 ${FOCUS_RING}`}
            />
          </div>
          <div className="flex max-h-[34rem] flex-col gap-4 overflow-y-auto pr-1">
            {visibleGroups.map((g) => (
              <div key={g.block} className="flex flex-col gap-1">
                <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.block}</h3>
                <ul className="flex flex-col">
                  {g.questions.map((x) => {
                    const selected = x.key === question.key
                    return (
                      <li key={x.key}>
                        <button
                          type="button"
                          onClick={() => onSelect(x.key)}
                          aria-current={selected ? "true" : undefined}
                          className={`w-full rounded-lg px-2 py-1.5 text-left text-sm leading-snug text-pretty ${FOCUS_RING} ${
                            selected
                              ? "bg-[var(--brand-teal)]/15 font-medium text-teal-100"
                              : "text-slate-300 hover:bg-brand-navy-1"
                          }`}
                        >
                          {x.text}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
            {visibleGroups.length === 0 && (
              <p className="px-2 text-sm text-slate-400">No questions match that search.</p>
            )}
          </div>
        </nav>

        <div className={`${CARD_CLASS} flex min-h-96 flex-col gap-5`}>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{question.block}</p>
            <h3 className="text-lg font-semibold leading-snug text-slate-50 text-pretty">{question.text}</h3>
            {note && <p className="text-sm text-slate-400">{note}</p>}
          </div>
          <div className="flex-1">
            {tally.meetsFloor ? (
              <BarList key={question.key} bars={tally.bars} label={question.text} />
            ) : (
              <FloorState base={tally.base} />
            )}
          </div>
          {tally.meetsFloor && <PanelFooter base={tally.base} multi={tally.multi} />}
        </div>
      </div>

      <MarketInsights orgs={orgs} servicesSelected={servicesSelected} />
    </section>
  )
}
