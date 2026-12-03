import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { DEFAULT_AREA_SLUG, DEFAULT_QUESTION_KEY, isAreaSlug, isQuestionKey } from "@/lib/hr-vendor-data"
import { HrPreviewClient, type HrTab } from "./client"

export const metadata: Metadata = {
  title: "HR vendor dashboard (preview) | People 1st HR Intelligence",
  robots: { index: false, follow: false },
}

const STAFF_DOMAIN = "@gemevents.co"
const TABS: HrTab[] = ["market", "pipeline", "explore"]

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
  const category = first(params.category)
  const tab = first(params.tab) as HrTab | undefined
  const q = first(params.q)

  return (
    <HrPreviewClient
      initialCategory={isAreaSlug(category) ? category! : DEFAULT_AREA_SLUG}
      initialTab={tab && TABS.includes(tab) ? tab : "market"}
      initialQuestion={isQuestionKey(q) ? q! : DEFAULT_QUESTION_KEY}
    />
  )
}
