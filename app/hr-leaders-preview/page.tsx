import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { HrLeadersPreviewClient, LEADER_TABS, type LeaderTab } from "./client"

export const metadata: Metadata = {
  title: "HR leader dashboard (preview) | People 1st HR Intelligence",
  robots: { index: false, follow: false },
}

const STAFF_DOMAIN = "@gemevents.co"

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export default async function HrLeadersPreviewPage({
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
  const tab = first(params.tab) as LeaderTab | undefined
  const ref = first(params.as)?.trim().slice(0, 200) || null

  return (
    <HrLeadersPreviewClient initialTab={tab && LEADER_TABS.includes(tab) ? tab : "overview"} initialRef={ref} />
  )
}
