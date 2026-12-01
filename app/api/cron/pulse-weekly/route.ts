import { sendPulseEmails } from "@/lib/pulse-email"
import {
  createPulseAdminClient,
  PULSE_QUESTION_COLUMNS,
  sendPulseResults,
  toPulseQuestionRow,
  type PulseResultsSendSummary,
} from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

type Admin = ReturnType<typeof createPulseAdminClient>
type WeeklyOutcome = { status: number; body: Record<string, unknown> }

async function sendWeeklyQuestion(admin: Admin): Promise<WeeklyOutcome> {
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
    return { status: 500, body: { ok: false, error: "db_error", detail: findError.message } }
  }
  if (!candidate) {
    console.log("[v0] pulse-weekly: no question scheduled for", todayUtc)
    return { status: 200, body: { ok: true, question: null, sent: 0, failed: 0 } }
  }

  // Claim the send before emailing so a retry can never send twice.
  const { data: claimed, error: claimError } = await admin
    .from("pulse_questions")
    .update({ email_sent_at: nowIso })
    .eq("id", candidate.id)
    .is("email_sent_at", null)
    .select(PULSE_QUESTION_COLUMNS)
    .maybeSingle()

  if (claimError) {
    console.error("[v0] pulse-weekly claim failed:", claimError)
    return { status: 500, body: { ok: false, error: "db_error", detail: claimError.message } }
  }
  if (!claimed) {
    return { status: 200, body: { ok: true, question: candidate.id, sent: 0, failed: 0, note: "already_sent" } }
  }

  const { data: recipients, error: recipientError } = await admin.rpc("get_pulse_email_recipients", {
    p_question_id: claimed.id,
  })
  if (recipientError) {
    console.error("[v0] pulse-weekly recipients failed:", recipientError)
    return { status: 500, body: { ok: false, question: claimed.id, error: "recipients_failed" } }
  }

  const emails = ((recipients ?? []) as Array<{ email: string | null } | string>)
    .map((row) => (typeof row === "string" ? row : row.email))
    .filter((e): e is string => !!e)

  const { sent, failed } = await sendPulseEmails(toPulseQuestionRow(claimed), emails)

  console.log(`[v0] pulse-weekly question=${claimed.id} sent=${sent} failed=${failed}`)
  return { status: 200, body: { ok: true, question: claimed.id, sent, failed } }
}

async function sendPendingResults(admin: Admin): Promise<PulseResultsSendSummary[]> {
  try {
    const { data, error } = await admin.rpc("get_pulse_results_pending")
    if (error) {
      console.error("[v0] pulse-results pending lookup failed:", error)
      return []
    }
    const ids = ((data ?? []) as Array<{ question_id: string | null } | string>)
      .map((row) => (typeof row === "string" ? row : row.question_id))
      .filter((id): id is string => !!id)

    const summaries: PulseResultsSendSummary[] = []
    for (const id of ids) {
      summaries.push(await sendPulseResults(id))
    }
    return summaries
  } catch (error) {
    console.error("[v0] pulse-results pending threw:", error)
    return []
  }
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 })
  }

  const admin = createPulseAdminClient()

  let weekly: WeeklyOutcome
  try {
    weekly = await sendWeeklyQuestion(admin)
  } catch (error) {
    console.error("[v0] pulse-weekly threw:", error)
    weekly = { status: 500, body: { ok: false, error: "exception" } }
  }

  const results = await sendPendingResults(admin)

  return Response.json({ ...weekly.body, results }, { status: weekly.status })
}
