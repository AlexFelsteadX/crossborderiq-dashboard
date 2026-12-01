import { createClient } from "@/lib/supabase/server"
import { sendEmail } from "@/lib/email"
import { TEAM_NOTE_MAX, validTeamTopic } from "@/lib/ask-cbiq-signals"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_QUESTION_LENGTH = 2000

type TeamHelpResult = { ok: true; already_requested: boolean } | { ok: false; error: string }

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

export async function POST(request: Request) {
  let body: { topic?: unknown; note?: unknown; question?: unknown }
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: "invalid_request" }, 400)
  }

  const topic = validTeamTopic(body.topic)
  if (!topic) return json({ ok: false, error: "topic" }, 400)
  const note = typeof body.note === "string" ? body.note.trim() : ""
  if (note.length > TEAM_NOTE_MAX) return json({ ok: false, error: "note_length" }, 400)
  const question = typeof body.question === "string" ? body.question.trim().slice(0, MAX_QUESTION_LENGTH) : ""

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ ok: false, error: "not_signed_in" }, 401)

  // Session client on purpose: the function identifies the member from their own session.
  const { data, error } = await supabase.rpc("request_team_help", {
    p_topic: topic,
    p_note: note,
    p_question: question,
  })
  if (error || !data || typeof data !== "object") {
    console.error("[team-help] rpc failed:", error?.message ?? "empty result")
    return json({ ok: false, error: "unknown" }, 500)
  }
  const result = data as TeamHelpResult

  if (result.ok && !result.already_requested) {
    const notifyTo = process.env.PARTNER_INTRO_NOTIFY_EMAIL
    if (!notifyTo) {
      console.warn("[team-help] PARTNER_INTRO_NOTIFY_EMAIL is not set; skipping notification email.")
    } else {
      const rows: [string, string][] = [
        ["Member email", user.email ?? "unknown"],
        ["Topic", topic],
        ["Note", note || "(none)"],
        ["Question asked", question || "(none)"],
        ["Requested at (UTC)", new Date().toISOString().replace("T", " ").slice(0, 19)],
      ]
      const html = [
        "<p>This member has asked to talk to the team.</p>",
        ...rows.map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`),
      ].join("\n")
      await sendEmail({
        to: notifyTo,
        subject: `New team request: ${topic}`,
        html,
        ...(user.email ? { replyTo: user.email } : {}),
      })
    }
  }

  return json(result)
}
