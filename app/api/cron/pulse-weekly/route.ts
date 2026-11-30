import { sendPulseEmails } from "@/lib/pulse-email"
import { createPulseAdminClient, toOptions } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 })
  }

  const admin = createPulseAdminClient()
  const now = new Date()
  const nowIso = now.toISOString()
  const todayUtc = nowIso.slice(0, 10)

  const { data: candidate, error: findError } = await admin
    .from("pulse_questions")
    .select("id")
    .eq("status", "live")
    .eq("email_send_on", todayUtc)
    .is("email_sent_at", null)
    .or(`closes_at.is.null,closes_at.gt.${nowIso}`)
    .limit(1)
    .maybeSingle()

  if (findError) {
    console.error("[v0] pulse-weekly lookup failed:", findError)
    return Response.json({ ok: false, error: "lookup_failed" }, { status: 500 })
  }
  if (!candidate) {
    console.log("[v0] pulse-weekly: no question scheduled for", todayUtc)
    return Response.json({ ok: true, question: null, sent: 0, failed: 0 })
  }

  // Claim the send before emailing so a retry can never send twice.
  const { data: claimed, error: claimError } = await admin
    .from("pulse_questions")
    .update({ email_sent_at: nowIso })
    .eq("id", candidate.id)
    .is("email_sent_at", null)
    .select("id,question,options,submitter_industry")
    .maybeSingle()

  if (claimError) {
    console.error("[v0] pulse-weekly claim failed:", claimError)
    return Response.json({ ok: false, error: "claim_failed" }, { status: 500 })
  }
  if (!claimed) {
    return Response.json({ ok: true, question: candidate.id, sent: 0, failed: 0, note: "already_sent" })
  }

  const { data: recipients, error: recipientError } = await admin.rpc("get_pulse_email_recipients", {
    p_question_id: claimed.id,
  })
  if (recipientError) {
    console.error("[v0] pulse-weekly recipients failed:", recipientError)
    return Response.json({ ok: false, question: claimed.id, error: "recipients_failed" }, { status: 500 })
  }

  const emails = ((recipients ?? []) as Array<{ email: string | null } | string>)
    .map((row) => (typeof row === "string" ? row : row.email))
    .filter((e): e is string => !!e)

  const { sent, failed } = await sendPulseEmails(
    {
      id: claimed.id,
      question: claimed.question,
      options: toOptions(claimed.options),
      submitter_industry: claimed.submitter_industry ?? null,
    },
    emails,
  )

  console.log(`[v0] pulse-weekly question=${claimed.id} sent=${sent} failed=${failed}`)
  return Response.json({ ok: true, question: claimed.id, sent, failed })
}
