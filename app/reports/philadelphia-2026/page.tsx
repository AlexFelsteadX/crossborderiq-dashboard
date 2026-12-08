import type { Metadata } from "next"
import type { ReportViewer } from "@/components/reports/report-landing"
import { ShortReportLanding } from "@/components/reports/short-report-landing"
import { PHILADELPHIA_2026 } from "@/lib/reports/philadelphia-2026"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: PHILADELPHIA_2026.metaTitle,
  description: PHILADELPHIA_2026.metaDescription,
  robots: { index: false, follow: false },
}

export default async function Philadelphia2026ReportPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const signInHref = `/login?next=${encodeURIComponent(`/reports/${PHILADELPHIA_2026.slug}`)}`

  let viewer: ReportViewer
  if (user) {
    const { data: tier } = await supabase.rpc("current_tier")
    viewer = {
      signedIn: true,
      dashboardHref: tier === "vendor" ? "/vendor-premium-dashboard" : "/premium-dashboard",
    }
  } else {
    viewer = { signedIn: false, signInHref }
  }

  return <ShortReportLanding report={PHILADELPHIA_2026} viewer={viewer} signInHref={signInHref} />
}
