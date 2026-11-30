import { createClient } from "@/lib/supabase/server"
import { sendEmail } from "@/lib/email"
import { PARTNER_NOTE_MAX, isPartnerServiceArea } from "@/lib/ask-cbiq-signals"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_QUESTION_LENGTH = 2000

type IntroResult = { ok: true; already_requested: boolean } | { ok: false; error: string }

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

export async function POST(request: Request) {
  let body: { serviceArea?: unknown; note?: unknown; question?: unknown }
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: "invalid_request" }, 400)
  }

  const serviceArea = body.serviceArea
  if (!isPartnerServiceArea(serviceArea)) return json({ ok: false, error: "service_area" }, 400)
  const note = typeof body.note === "string" ? body.note.trim() : ""
  if (note.length > PARTNER_NOTE_MAX) return json({ ok: false, error: "note_length" }, 400)
  const question = typeof body.question === "string" ? body.question.trim().slice(0, MAX_QUESTION_LENGTH) : ""

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ ok: false, error: "not_signed_in" }, 401)

  // Session client on purpose: the function identifies the member from their own session.
  const { data, error } = await supabase.rpc("request_partner_intro", {
    p_service_area: serviceArea,
    p_note: note,
    p_question: question,
  })
  if (error || !data || typeof data !== "object") {
    console.error("[partner-intro] rpc failed:", error?.message ?? "empty result")
    return json({ ok: false, error: "unknown" }, 500)
  }
  const result = data as IntroResult

  if (result.ok && !result.already_requested) {
    const notifyTo = process.env.PARTNER_INTRO_NOTIFY_EMAIL
    if (!notifyTo) {
      console.warn("[partner-intro] PARTNER_INTRO_NOTIFY_EMAIL is not set; skipping notification email.")
    } else {
      const { data: tier } = await supabase.rpc("current_tier")
      const rows: [string, string][] = [
        ["Member email", user.email ?? "unknown"],
        ["Tier", typeof tier === "string" ? tier : "unknown"],
        ["Service area", serviceArea],
        ["Note", note || "(none)"],
        ["Question asked", question || "(none)"],
        ["Requested at (UTC)", new Date().toISOString().replace("T", " ").slice(0, 19)],
      ]
      const html = [
        "<p>This member has asked for a list of member providers in this service area.</p>",
        ...rows.map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`),
      ].join("\n")
      await sendEmail({
        to: notifyTo,
        subject: `Provider list request: ${serviceArea}`,
        html,
        ...(user.email ? { replyTo: user.email } : {}),
      })
    }
  }

  return json(result)
}
