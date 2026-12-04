"use client"

import { useEffect, useMemo, useState } from "react"
import { Info } from "lucide-react"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  EMPTY_FILTERS,
  TOTAL_ORGS,
  filterOrgs,
  getPipeline,
  prioritizingServices,
  type Filters,
  type SingleFilterKey,
} from "@/lib/hr-vendor-data"
import { FilterBar } from "@/components/hr-preview/filter-bar"
import { PipelineTab } from "@/components/hr-preview/pipeline-tab"
import { ExploreTab } from "@/components/hr-preview/explore-tab"
import { FOCUS_RING } from "@/components/hr-preview/ui"

export type HrTab = "pipeline" | "explore"

export const FILTER_PARAMS: Record<SingleFilterKey, string> = {
  priority: "priority",
  region: "hq",
  size: "size",
  aiStage: "ai",
}

const TAB_TRIGGER = `rounded-lg px-3 py-2 text-sm font-medium text-slate-300 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground ${FOCUS_RING}`

export function HrPreviewClient({ initialTab, initialQuestion, initialFilters }: {
  initialTab: HrTab
  initialQuestion: string
  initialFilters: Filters
}) {
  const [tab, setTab] = useState<HrTab>(initialTab)
  const [questionKey, setQuestionKey] = useState(initialQuestion)
  const [filters, setFilters] = useState<Filters>(initialFilters)

  const orgs = useMemo(() => filterOrgs(filters), [filters])
  const exploreOrgs = useMemo(() => prioritizingServices(orgs, filters.services), [orgs, filters.services])
  const pipelineCount = useMemo(() => getPipeline(orgs, { services: filters.services }).length, [orgs, filters.services])

  useEffect(() => {
    const params = new URLSearchParams()
    params.set("tab", tab)
    if (tab === "explore") params.set("q", questionKey)
    if (filters.services.length > 0) params.set("services", filters.services.join(","))
    for (const [key, param] of Object.entries(FILTER_PARAMS) as [SingleFilterKey, string][]) {
      const value = filters[key]
      if (value) params.set(param, value)
    }
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`)
  }, [tab, questionKey, filters])

  function setFilter(key: SingleFilterKey, value: string | null) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function setServices(services: string[]) {
    setFilters((prev) => ({ ...prev, services }))
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
  }

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div aria-hidden="true" className="fixed inset-0 -z-10 bg-brand-navy-3" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_55%_45%_at_100%_0%,rgb(var(--brand-teal-rgb)_/_0.07),transparent_70%)]"
      />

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

        <FilterBar
          filters={filters}
          onServicesChange={setServices}
          onChange={setFilter}
          onClear={clearFilters}
          shown={tab === "pipeline" ? pipelineCount : exploreOrgs.length}
          total={TOTAL_ORGS}
        />

        <Tabs
          id="hr-tabs"
          value={tab}
          onValueChange={(v) => setTab(v as HrTab)}
          className="scroll-mt-48 gap-6"
        >
          <TabsList className="h-auto w-full justify-start gap-1 rounded-xl border border-slate-700/50 bg-brand-navy-2 p-1 shadow-[0_1px_2px_rgb(0_0_0_/_0.25)] sm:w-auto">
            <TabsTrigger value="pipeline" className={TAB_TRIGGER}>
              Review pipeline
            </TabsTrigger>
            <TabsTrigger value="explore" className={TAB_TRIGGER}>
              Explore the data
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pipeline">
            <PipelineTab orgs={orgs} services={filters.services} onClearFilters={clearFilters} />
          </TabsContent>
          <TabsContent value="explore">
            <ExploreTab
              orgs={exploreOrgs}
              questionKey={questionKey}
              onSelect={setQuestionKey}
              servicesSelected={filters.services.length > 0}
            />
          </TabsContent>
        </Tabs>
      </main>

      <GlobalFooter />
    </div>
  )
}
