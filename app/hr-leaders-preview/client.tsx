"use client"

import { useCallback, useMemo, useState, type ReactNode } from "react"
import useSWR from "swr"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { DashboardTabBar } from "@/components/dashboard/dashboard-tab-bar"
import { CARD_CLASS } from "@/components/hr-preview/ui"
import { createClient } from "@/lib/supabase/client"
import type { LeaderDashboard, PreviewLeader } from "@/lib/hr-leader-dashboard"
import { HrLeadersHeader, StaffNotice } from "@/components/hr-leaders/header"
import { OverviewTab } from "@/components/hr-leaders/overview-tab"
import { CompareTab } from "@/components/hr-leaders/compare-tab"
import { ExploreTab } from "@/components/hr-leaders/explore-tab"
import { CommunityTab } from "@/components/hr-leaders/community-tab"
import { ComingSoonPill } from "@/components/hr-leaders/ui"

export type LeaderTab = "overview" | "compare" | "explore" | "community"
export const LEADER_TABS: LeaderTab[] = ["overview", "compare", "explore", "community"]

const SWR_OPTS = { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }

function Skeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" aria-busy="true" aria-label="Loading dashboard">
      {[0, 1].map((col) => (
        <div key={col} className="flex flex-col gap-6">
          {[0, 1].map((i) => (
            <div key={i} className={`${CARD_CLASS} flex flex-col gap-3`}>
              <div className="h-4 w-40 animate-pulse rounded bg-slate-700/60" />
              <div className="h-3 w-full animate-pulse rounded bg-slate-700/40" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-slate-700/40" />
              <div className="h-3 w-3/5 animate-pulse rounded bg-slate-700/40" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function HrLeadersPreviewClient({ initialTab, initialRef }: { initialTab: LeaderTab; initialRef: string | null }) {
  const supabase = useMemo(() => createClient(), [])
  const [tab, setTab] = useState<LeaderTab>(initialTab)
  const [ref, setRef] = useState<string | null>(initialRef)

  const updateUrl = useCallback((key: string, value: string | null) => {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    window.history.replaceState(null, "", url.toString())
  }, [])

  const selectTab = useCallback(
    (t: LeaderTab) => {
      setTab(t)
      updateUrl("tab", t === "overview" ? null : t)
    },
    [updateUrl],
  )

  const selectRef = useCallback(
    (r: string | null) => {
      setRef(r)
      updateUrl("as", r)
    },
    [updateUrl],
  )

  const leaders = useSWR(
    "hr-preview-leaders",
    async () => {
      const { data, error } = await supabase.rpc("get_hr_preview_leaders")
      if (error) throw error
      return (Array.isArray(data) ? data : []) as PreviewLeader[]
    },
    SWR_OPTS,
  )

  const dashboard = useSWR(
    ["hr-leader-dashboard", ref],
    async () => {
      const { data, error } = await supabase.rpc("get_hr_leader_dashboard", { p_ref: ref })
      if (error) throw error
      return data as LeaderDashboard
    },
    { ...SWR_OPTS, keepPreviousData: false },
  )

  const tabs = [
    { id: "overview" as const, label: "Overview" },
    { id: "compare" as const, label: "How You Compare" },
    { id: "explore" as const, label: "Explore the Data" },
    {
      id: "community" as const,
      // DashboardTabBar renders the label as a node; the cast lets the pill sit inside it without editing the shared component.
      label: (
        <span className="inline-flex items-center">
          Community
          <ComingSoonPill />
        </span>
      ) as ReactNode as unknown as string,
    },
  ]

  let body: ReactNode
  if (tab === "community") {
    body = <CommunityTab />
  } else if (dashboard.isLoading) {
    body = <Skeleton />
  } else if (dashboard.error) {
    body = <p className="text-sm text-red-300">Could not load the dashboard. Please try again.</p>
  } else if (!dashboard.data || !dashboard.data.ok || !Array.isArray(dashboard.data.questions)) {
    body = <p className="text-sm text-slate-300">This preview is not available.</p>
  } else if (tab === "compare") {
    body = <CompareTab data={dashboard.data} />
  } else if (tab === "explore") {
    body = <ExploreTab data={dashboard.data} />
  } else {
    body = <OverviewTab data={dashboard.data} onSelectTab={selectTab} />
  }

  return (
    <div className="relative min-h-screen bg-brand-navy">
      <div className="fixed inset-0 -z-10 bg-brand-navy" />
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgb(var(--brand-teal-deep-rgb)_/_0.4),transparent)]" />
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_60%_40%_at_80%_60%,rgb(var(--brand-teal-deep-rgb)_/_0.15),transparent)]" />
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_50%_30%_at_10%_80%,rgb(var(--brand-teal-deep-rgb)_/_0.1),transparent)]" />

      <GlobalNav />

      <main className="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 py-10">
        <HrLeadersHeader />
        <StaffNotice
          leaders={leaders.data ?? []}
          loading={leaders.isLoading}
          failed={Boolean(leaders.error)}
          value={ref}
          onChange={selectRef}
        />
        <DashboardTabBar
          tabs={tabs}
          activeTab={tab}
          onSelect={selectTab}
          ariaLabel="HR leader dashboard view"
          tabIdPrefix="leader-tab-"
          panelIdPrefix="leader-panel-"
          className="overflow-x-auto"
        />
        <div id={`leader-panel-${tab}`} role="tabpanel" aria-labelledby={`leader-tab-${tab}`} className="pt-2">
          {body}
        </div>
      </main>

      <GlobalFooter />
    </div>
  )
}
