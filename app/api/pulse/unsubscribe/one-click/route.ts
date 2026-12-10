import { verifyUnsubscribeToken } from "@/lib/pulse-links"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Target of the List-Unsubscribe header. Mail clients POST here (RFC 8058).
// A person who opens the URL in a browser is sent to the confirmation page instead,
// so a GET never unsubscribes anyone.
export async function GET(req: Request) {
  const url = new URL(req.url)
  const params = new URLSearchParams()
  const e = url.searchParams.get("e")
  const t = url.searchParams.get("t")
  if (e) params.set("e", e)
  if (t) params.set("t", t)
  return Response.redirect(new URL(`/pulse/unsubscribe?${params.toString()}`, url.origin), 303)
}

export async function POST(req: Request) {
  const url = new URL(req.url)
  const email = verifyUnsubscribeToken(url.searchParams.get("e"), url.searchParams.get("t"))
  if (!email) return Response.json({ ok: false, error: "invalid_link" }, { status: 403 })

  let oneClick = false
  try {
    const form = await req.formData()
    oneClick = form.get("List-Unsubscribe") === "One-Click"
  } catch {
    oneClick = false
  }
  if (!oneClick) return Response.json({ ok: false, error: "invalid_request" }, { status: 400 })

  // Loaded only after the link is verified, so a GET or a rejected POST never loads database code.
  const { createPulseAdminClient } = await import("@/lib/pulse-server")
  const admin = createPulseAdminClient()
  const { error } = await admin
    .from("pulse_email_optouts")
    .upsert({ email, opted_out_at: new Date().toISOString() }, { onConflict: "email" })

  if (error) {
    console.error("[v0] pulse one-click unsubscribe failed:", error)
    return Response.json({ ok: false, error: "server_error" }, { status: 500 })
  }

  return Response.json({ ok: true })
}
