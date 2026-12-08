import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { DEFAULT_QUESTION_KEY, isQuestionKey, sanitizeFilters, stageFromParam } from "@/lib/hr-vendor-data"
import { HrPreviewClient, type HrTab } from "./client"

export const metadata: Metadata = {
  title: "HR vendor dashboard (preview) | People 1st HR Intelligence",
  robots: { index: false, follow: false },
}

const STAFF_DOMAIN = "@gemevents.co"
const TABS: HrTab[] = ["pipeline", "not-reviewing", "explore"]

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export default async function HrPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email?.toLowerCase().endsWith(STAFF_DOMAIN)) notFound()

  const params = await searchParams
  const tab = first(params.tab) as HrTab | undefined
  const q = first(params.q)
  const filters = sanitizeFilters({
    services: first(params.services),
    priority: first(params.priority),
    region: first(params.hq),
    size: first(params.size),
    aiStage: first(params.ai),
  })

  return (
    <HrPreviewClient
      initialTab={tab && TABS.includes(tab) ? tab : "pipeline"}
      initialQuestion={isQuestionKey(q) ? q! : DEFAULT_QUESTION_KEY}
      initialFilters={filters}
      initialStage={stageFromParam(first(params.stage))}
      initialMode={first(params.data) === "live" ? "live" : "sample"}
    />
  )
}
