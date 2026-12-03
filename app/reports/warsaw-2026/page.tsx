import type { Metadata } from "next"
import { ReportLanding, type ReportViewer } from "@/components/reports/report-landing"
import { ReportAskBox } from "@/components/reports/report-ask-box"
import { WARSAW_2026 } from "@/lib/reports/warsaw-2026"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: WARSAW_2026.metaTitle,
  description: WARSAW_2026.metaDescription,
  robots: { index: false, follow: false },
}

const TEASER_TEXT =
  "The full report covers the Market Transformation Index, who is in the room, reporting line and structure, pressures, leadership and employee expectations, technology and AI, investment focus, and the forces reshaping Global Mobility. Sign in to view it. Registered for GME Leaders Exchange Warsaw? Your CBIQ access is already set up with the email you registered with."

export default async function Warsaw2026ReportPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let viewer: ReportViewer
  if (user) {
    const { data: tier } = await supabase.rpc("current_tier")
    viewer = {
      signedIn: true,
      dashboardHref: tier === "vendor" ? "/vendor-premium-dashboard" : "/premium-dashboard",
    }
  } else {
    viewer = {
      signedIn: false,
      signInHref: `/login?next=${encodeURIComponent(`/reports/${WARSAW_2026.slug}`)}`,
    }
  }

  return (
    <ReportLanding
      report={WARSAW_2026}
      viewer={viewer}
      teaser={{ text: TEASER_TEXT }}
      afterPairs={<ReportAskBox signedIn={viewer.signedIn} />}
    />
  )
}
