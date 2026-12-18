"use client"

import { useEffect, useMemo, useState, type ComponentType } from "react"
import useSWR from "swr"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { AlertTriangle, BarChart3, Info, ListChecks, Loader2, ShieldAlert, Users } from "lucide-react"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { createClient } from "@/lib/supabase/client"
import {
  EMPTY_FILTERS,
  SAMPLE_ORGS,
  STAGE_PARAMS,
  filterOrgs,
  fromLive,
  type OrgSet,
  getNotReviewing,
  getPipeline,
  getQuestionGroups,
  prioritizingServices,
  type Filters,
  type SingleFilterKey,
  type StageName,
} from "@/lib/hr-vendor-data"
import { FilterBar } from "@/components/hr-preview/filter-bar"
import { PipelineTab } from "@/components/hr-preview/pipeline-tab"
import { ExploreTab } from "@/components/hr-preview/explore-tab"
import { NotReviewingTab } from "@/components/hr-preview/not-reviewing-tab"
import { FOCUS_RING } from "@/components/hr-preview/ui"

export type HrTab = "pipeline" | "not-reviewing" | "explore"

export const FILTER_PARAMS: Record<SingleFilterKey, string> = {
  priority: "priority",
  region: "hq",
  size: "size",
  aiStage: "ai",
}

const QUESTION_COUNT = getQuestionGroups().reduce((sum, g) => sum + g.questions.length, 0)

export type DataMode = "sample" | "live"

const NO_ORGS: OrgSet = []

const DATA_MODES: { value: DataMode; label: string }[] = [
  { value: "sample", label: "Sample data" },
  { value: "live", label: "Live data" },
]

async function fetchLiveOrgs(): Promise<OrgSet> {
  const { data, error } = await createClient().rpc("get_hr_preview_data")
  if (error) throw error
  return fromLive(data)
}

function DataSwitch({ mode, onChange }: { mode: DataMode; onChange: (mode: DataMode) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Data source"
      className="flex shrink-0 rounded-lg border border-slate-700 bg-brand-navy-2/60 p-1"
    >
      {DATA_MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          role="radio"
          aria-checked={mode === m.value}
          onClick={() => onChange(m.value)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${FOCUS_RING} ${
            mode === m.value ? "bg-slate-100 text-brand-navy" : "text-slate-300 hover:text-slate-100"
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}

function TabButton({ value, icon: Icon, title, description, badge, badgeLabel }: {
  value: HrTab
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  title: string
  description: string
  badge: number
  badgeLabel: string
}) {
  return (
    <TabsPrimitive.Trigger
      value={value}
      className={`group flex min-w-0 items-start gap-3 rounded-xl border-2 border-slate-700/60 bg-brand-navy-2/60 p-4 text-left transition-colors hover:border-slate-500 hover:bg-brand-navy-2 data-[state=active]:border-[var(--brand-teal)] data-[state=active]:bg-[var(--brand-teal)]/10 data-[state=active]:hover:bg-[var(--brand-teal)]/10 ${FOCUS_RING}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-brand-navy-1 text-slate-400 transition-colors group-hover:text-slate-200 group-data-[state=active]:border-[var(--brand-teal)]/50 group-data-[state=active]:text-[var(--brand-teal)]">
        <Icon className="h-5 w-5" aria-hidden={true} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-base font-semibold text-slate-100">{title}</span>
          <span className="shrink-0 rounded-full border border-slate-600 bg-brand-navy-1 px-2 py-0.5 text-xs font-semibold text-slate-300 tabular-nums group-data-[state=active]:border-[var(--brand-teal)] group-data-[state=active]:bg-[var(--brand-teal)] group-data-[state=active]:text-brand-navy">
            {badge}
            <span className="sr-only">{` ${badgeLabel}`}</span>
          </span>
        </span>
        <span className="text-sm leading-snug text-slate-400 text-pretty">{description}</span>
      </span>
    </TabsPrimitive.Trigger>
  )
}

export function HrPreviewClient({ initialTab, initialQuestion, initialFilters, initialStage, initialMode }: {
  initialTab: HrTab
  initialQuestion: string
  initialFilters: Filters
  initialStage: StageName | null
  initialMode: DataMode
}) {
  const [tab, setTab] = useState<HrTab>(initialTab)
  const [questionKey, setQuestionKey] = useState(initialQuestion)
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [stage, setStage] = useState<StageName | null>(initialStage)
  const [mode, setMode] = useState<DataMode>(initialMode)

  const live = useSWR(mode === "live" ? "hr-preview-live" : null, fetchLiveOrgs, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  })
  const liveOrgs = live.data ?? NO_ORGS
  const liveLoading = mode === "live" && live.isLoading
  const liveFailed = mode === "live" && !live.isLoading && (live.error !== undefined || liveOrgs.length === 0)
  const source = mode === "live" ? liveOrgs : SAMPLE_ORGS

  const orgs = useMemo(() => filterOrgs(filters, source), [filters, source])
  const exploreOrgs = useMemo(() => prioritizingServices(orgs, filters.services), [orgs, filters.services])
  const pipelineCount = useMemo(() => getPipeline(orgs, { services: filters.services }).length, [orgs, filters.services])
  const notReviewingCount = useMemo(
    () => getNotReviewing(orgs, { services: filters.services }).length,
    [orgs, filters.services],
  )

  useEffect(() => {
    const params = new URLSearchParams()
    params.set("tab", tab)
    if (tab === "explore") params.set("q", questionKey)
    if (filters.services.length > 0) params.set("services", filters.services.join(","))
    for (const [key, param] of Object.entries(FILTER_PARAMS) as [SingleFilterKey, string][]) {
      const value = filters[key]
      if (value) params.set(param, value)
    }
    if (stage) params.set("stage", STAGE_PARAMS[stage])
    if (mode === "live") params.set("data", "live")
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`)
  }, [tab, questionKey, filters, stage, mode])

  function setFilter(key: SingleFilterKey, value: string | null) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function setServices(services: string[]) {
    setFilters((prev) => ({ ...prev, services }))
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
    setStage(null)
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            {mode === "sample" ? (
              <div
                role="note"
                className="flex flex-1 items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>Sample data. Every organization and figure on this page is invented for this preview.</p>
              </div>
            ) : (
              <div
                role="note"
                aria-live="polite"
                className="flex flex-1 items-start gap-2 rounded-lg border border-rose-500/50 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  {liveLoading || liveFailed
                    ? "Live data. Staff only. Do not share or screenshot outside the team."
                    : `Live data. ${liveOrgs.length} HR leaders so far. Staff only. Do not share or screenshot outside the team.`}
                </p>
              </div>
            )}
            <DataSwitch mode={mode} onChange={setMode} />
          </div>
        </header>

        {liveLoading ? (
          <div
            role="status"
            className="flex items-center justify-center gap-3 rounded-xl border border-slate-700/60 bg-brand-navy-2/60 px-4 py-16 text-sm text-slate-300"
          >
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Loading live data
          </div>
        ) : liveFailed ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-4 rounded-xl border border-slate-700/60 bg-brand-navy-2/60 px-4 py-16 text-center"
          >
            <AlertTriangle className="h-6 w-6 text-rose-300" aria-hidden="true" />
            <p className="text-base font-semibold text-slate-100">Live data could not be loaded.</p>
            <button
              type="button"
              onClick={() => setMode("sample")}
              className={`rounded-lg bg-[var(--brand-teal)] px-4 py-2 text-sm font-semibold text-brand-navy hover:opacity-90 ${FOCUS_RING}`}
            >
              Switch to sample data
            </button>
          </div>
        ) : (
        <>
        <FilterBar
          filters={filters}
          onServicesChange={setServices}
          onChange={setFilter}
          onClear={clearFilters}
          shown={
            tab === "pipeline" ? pipelineCount : tab === "not-reviewing" ? notReviewingCount : exploreOrgs.length
          }
          total={source.length}
          stageActive={stage !== null}
        />

        <Tabs
          id="hr-tabs"
          value={tab}
          onValueChange={(v) => setTab(v as HrTab)}
          className="scroll-mt-48 gap-6"
        >
          <TabsPrimitive.List aria-label="Dashboard sections" className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <TabButton
              value="pipeline"
              icon={ListChecks}
              title="Review pipeline"
              description="Organizations reviewing their providers, one opportunity at a time."
              badge={pipelineCount}
              badgeLabel={pipelineCount === 1 ? "matching opportunity" : "matching opportunities"}
            />
            <TabButton
              value="not-reviewing"
              icon={Users}
              title="Related buyer priorities"
              description="Leaders with no review planned, and what matters to them."
              badge={notReviewingCount}
              badgeLabel={notReviewingCount === 1 ? "matching leader" : "matching leaders"}
            />
            <TabButton
              value="explore"
              icon={BarChart3}
              title="Explore the data"
              description="Every question we ask HR leaders, with the results."
              badge={QUESTION_COUNT}
              badgeLabel="questions"
            />
          </TabsPrimitive.List>

          <TabsContent value="pipeline">
            <PipelineTab
              orgs={orgs}
              services={filters.services}
              stage={stage}
              onStageChange={setStage}
              onClearFilters={clearFilters}
            />
          </TabsContent>
          <TabsContent value="not-reviewing">
            <NotReviewingTab orgs={orgs} services={filters.services} onClearFilters={clearFilters} />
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
        </>
        )}
      </main>

      <GlobalFooter />
    </div>
  )
}
