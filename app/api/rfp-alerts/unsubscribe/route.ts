import { verifyRfpUnsubscribeToken } from "@/lib/rfp-alert-links"
import { createPulseAdminClient } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  let body: { e?: string; t?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ ok: false, error: "invalid_link" }, { status: 400 })
  }

  const email = verifyRfpUnsubscribeToken(body.e, body.t)
  if (!email) return Response.json({ ok: false, error: "invalid_link" }, { status: 403 })

  const admin = createPulseAdminClient()
  const { error } = await admin
    .from("rfp_alert_optouts")
    .upsert({ email, opted_out_at: new Date().toISOString() }, { onConflict: "email" })

  if (error) {
    console.error("[v0] rfp-alerts unsubscribe failed:", error.message)
    return Response.json({ ok: false, error: "server_error" }, { status: 500 })
  }

  return Response.json({ ok: true })
}
