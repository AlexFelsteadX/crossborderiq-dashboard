"use client"

import { useEffect, useMemo, useState } from "react"
import { Info } from "lucide-react"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  EMPTY_FILTERS,
  TOTAL_ORGS,
  filterOrgs,
  getArea,
  getAreas,
  type FilterKey,
  type Filters,
} from "@/lib/hr-vendor-data"
import { FilterBar } from "@/components/hr-preview/filter-bar"
import { MarketTab } from "@/components/hr-preview/market-tab"
import { PipelineTab } from "@/components/hr-preview/pipeline-tab"
import { ExploreTab } from "@/components/hr-preview/explore-tab"
import { CARD_CLASS, FOCUS_RING } from "@/components/hr-preview/ui"

export type HrTab = "market" | "pipeline" | "explore"

const AREAS = getAreas()
const TAB_TRIGGER = `rounded-lg px-3 py-2 text-sm font-medium text-slate-300 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground ${FOCUS_RING}`

export function HrPreviewClient({ initialCategory, initialTab, initialQuestion }: {
  initialCategory: string
  initialTab: HrTab
  initialQuestion: string
}) {
  const [category, setCategory] = useState(initialCategory)
  const [tab, setTab] = useState<HrTab>(initialTab)
  const [questionKey, setQuestionKey] = useState(initialQuestion)
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)

  const area = getArea(category)
  const orgs = useMemo(() => filterOrgs(filters), [filters])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    params.set("category", category)
    params.set("tab", tab)
    if (tab === "explore") params.set("q", questionKey)
    else params.delete("q")
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`)
  }, [category, tab, questionKey])

  function setFilter(key: FilterKey, value: string | null) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
  }

  function showPipeline() {
    setTab("pipeline")
    document.getElementById("hr-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-brand-navy">
      <div className="fixed inset-0 -z-10 bg-brand-navy" />
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgb(var(--brand-teal-deep-rgb)_/_0.4),transparent)]" />

      <GlobalNav />

      <main className="mx-auto flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-8 px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-[var(--brand-teal)]">People 1st HR Intelligence</p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-50 text-balance sm:text-4xl">
              HR vendor dashboard
            </h1>
            <p className="text-xs text-slate-400">Data powered by CBIQ</p>
          </div>
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>Sample data. Every organization and figure on this page is invented for this preview.</p>
          </div>
        </header>

        <section aria-labelledby="category-heading" className={`${CARD_CLASS} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
          <div className="flex flex-col gap-1">
            <h2 id="category-heading" className="text-lg font-semibold text-slate-50">
              <label htmlFor="category-select">Your category</label>
            </h2>
            <p className="text-sm text-slate-400">Everything below re-centers on the category you sell into.</p>
          </div>
          <Select value={area.slug} onValueChange={setCategory}>
            <SelectTrigger
              id="category-select"
              className={`h-12 w-full border-[var(--brand-teal)]/50 bg-brand-navy-3 text-base font-medium text-slate-50 sm:w-[26rem] ${FOCUS_RING}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-96 border-slate-600 bg-brand-navy-2 text-slate-100">
              {AREAS.map((a) => (
                <SelectItem key={a.slug} value={a.slug}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>

        <FilterBar
          filters={filters}
          onChange={setFilter}
          onClear={clearFilters}
          shown={orgs.length}
          total={TOTAL_ORGS}
        />

        <Tabs
          id="hr-tabs"
          value={tab}
          onValueChange={(v) => setTab(v as HrTab)}
          className="scroll-mt-48 gap-6"
        >
          <TabsList className="h-auto w-full justify-start gap-1 rounded-xl border border-primary/20 bg-brand-navy-2 p-1 sm:w-auto">
            <TabsTrigger value="market" className={TAB_TRIGGER}>
              Your market
            </TabsTrigger>
            <TabsTrigger value="pipeline" className={TAB_TRIGGER}>
              Review pipeline
            </TabsTrigger>
            <TabsTrigger value="explore" className={TAB_TRIGGER}>
              Explore the data
            </TabsTrigger>
          </TabsList>

          <TabsContent value="market">
            <MarketTab orgs={orgs} area={area} onSeeAll={showPipeline} onClearFilters={clearFilters} />
          </TabsContent>
          <TabsContent value="pipeline">
            <PipelineTab orgs={orgs} area={area} onClearFilters={clearFilters} />
          </TabsContent>
          <TabsContent value="explore">
            <ExploreTab orgs={orgs} questionKey={questionKey} onSelect={setQuestionKey} />
          </TabsContent>
        </Tabs>
      </main>

      <GlobalFooter />
    </div>
  )
}
