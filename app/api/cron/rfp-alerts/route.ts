import { normalizeRecipients, sendRfpAlertEmails, toRfpAlertOpportunity } from "@/lib/rfp-alert-email"
import { createPulseAdminClient } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 })
  }

  if (process.env.RFP_ALERTS_PAUSED === "true") {
    console.log("[v0] rfp-alerts paused")
    return Response.json({ ok: true, paused: true })
  }

  const admin = createPulseAdminClient()

  const { data: recipientRows, error: recipientError } = await admin.rpc("get_rfp_alert_recipients")
  if (recipientError) {
    console.error("[v0] rfp-alerts recipients failed:", recipientError.message)
    return Response.json({ ok: false, error: "recipients_failed" }, { status: 500 })
  }
  const emails = normalizeRecipients((recipientRows ?? []) as unknown[])
  if (emails.length === 0) {
    console.log("[v0] rfp-alerts recipients=0")
    return Response.json({ ok: true, recipients: 0 })
  }

  // Claiming marks the opportunities as announced, so it runs once and only when a send follows.
  const { data: claimedRows, error: claimError } = await admin.rpc("claim_rfp_alerts")
  if (claimError) {
    console.error("[v0] rfp-alerts claim failed:", claimError.message)
    return Response.json({ ok: false, error: "claim_failed" }, { status: 500 })
  }
  const claimed = (claimedRows ?? []) as Array<Record<string, unknown>>
  if (claimed.length === 0) {
    console.log("[v0] rfp-alerts opportunities=0")
    return Response.json({ ok: true, opportunities: 0 })
  }

  const batchIds = [...new Set(claimed.map((row) => row.batch_id).filter((id): id is string => typeof id === "string"))]
  const opportunities = claimed.map(toRfpAlertOpportunity)

  const { sent, failed } = await sendRfpAlertEmails(opportunities, emails)

  let released = false
  if (sent === 0 && failed > 0 && batchIds.length > 0) {
    released = true
    for (const batchId of batchIds) {
      const { error } = await admin.rpc("release_rfp_alert_batch", { p_batch: batchId })
      if (error) {
        released = false
        console.error("[v0] rfp-alerts release failed:", error.message)
      }
    }
  }

  console.log(
    `[v0] rfp-alerts opportunities=${opportunities.length} recipients=${emails.length} sent=${sent} failed=${failed} released=${released}`,
  )
  const ok = !(sent === 0 && failed > 0)
  return Response.json(
    { ok, opportunities: opportunities.length, recipients: emails.length, sent, failed, released },
    { status: ok ? 200 : 500 },
  )
}
