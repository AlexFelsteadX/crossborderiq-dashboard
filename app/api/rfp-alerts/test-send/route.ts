import { timingSafeEqual } from "crypto"
import { sendRfpAlertEmails, toRfpAlertOpportunity, type RfpAlertOpportunity } from "@/lib/rfp-alert-email"
import { createPulseAdminClient } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const SAMPLE_OPPORTUNITIES: RfpAlertOpportunity[] = [
  {
    stage: "RFP active",
    industry_group: "Financial Services",
    region_group: "Europe",
    size_band: "10,000 to 24,999",
    contributed_at: "GME Leaders Exchange Warsaw",
  },
  {
    stage: "Considering",
    industry_group: "Technology & IT",
    region_group: "North America",
    size_band: "5,000 to 9,999",
    contributed_at: "GWD 2027 Contributor Survey",
  },
]

function keyMatches(key: string | null): boolean {
  const secret = process.env.PULSE_TEST_KEY
  if (!secret || !key) return false
  const a = Buffer.from(key)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Sends one preview to PULSE_TEST_EMAIL. Reads the read-only rfp_alert_candidates()
// preview and never calls claim_rfp_alerts, so nothing in the database changes.
export async function GET(req: Request) {
  const url = new URL(req.url)
  if (!keyMatches(url.searchParams.get("key"))) return new Response("Unauthorized", { status: 401 })

  const to = process.env.PULSE_TEST_EMAIL
  if (!to) return Response.json({ ok: false, error: "PULSE_TEST_EMAIL is not set" }, { status: 500 })

  let opportunities: RfpAlertOpportunity[] = []
  if (url.searchParams.get("sample") !== "1") {
    const admin = createPulseAdminClient()
    const { data, error } = await admin.rpc("rfp_alert_candidates")
    if (error) return Response.json({ ok: false, error: "db_error", detail: error.message }, { status: 500 })
    opportunities = ((data ?? []) as Array<Record<string, unknown>>).map(toRfpAlertOpportunity)
  }

  const sample = opportunities.length === 0
  if (sample) opportunities = SAMPLE_OPPORTUNITIES

  const { sent, failed } = await sendRfpAlertEmails(opportunities, [to], "[TEST] ")
  return Response.json({ ok: failed === 0, to, opportunities: opportunities.length, sample, sent, failed })
}
