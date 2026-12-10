import "server-only"
import { createClient } from "@supabase/supabase-js"
import { sendPulseResultsEmails } from "@/lib/pulse-email"

export function createPulseAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
}

export interface PulseQuestionRow {
  id: string
  question: string
  options: string[]
  submitter_industry: string | null
  has_submitter: boolean
}

export function toOptions(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((o) => String(o))
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.map((o) => String(o))
    } catch {
      return []
    }
  }
  return []
}

export const PULSE_QUESTION_COLUMNS = "id,question_text,options,submitter_industry,submitted_by_email"

// The submitter's address is reduced to a boolean so it never travels with the question row.
export function toPulseQuestionRow(data: {
  id: string
  question_text: string
  options: unknown
  submitter_industry: string | null
  submitted_by_email?: string | null
}): PulseQuestionRow {
  return {
    id: data.id,
    question: data.question_text,
    options: toOptions(data.options),
    submitter_industry: data.submitter_industry ?? null,
    has_submitter: !!data.submitted_by_email?.trim(),
  }
}

export type PulseQuestionLookup =
  | { question: PulseQuestionRow; error: null }
  | { question: null; error: null }
  | { question: null; error: string }

export async function getPulseQuestion(questionId: string): Promise<PulseQuestionLookup> {
  const admin = createPulseAdminClient()
  const { data, error } = await admin
    .from("pulse_questions")
    .select(PULSE_QUESTION_COLUMNS)
    .eq("id", questionId)
    .maybeSingle()
  if (error) {
    console.error("[v0] pulse_questions lookup failed:", error)
    return { question: null, error: error.message }
  }
  if (!data) return { question: null, error: null }
  return { question: toPulseQuestionRow(data), error: null }
}

export interface PulseResultsSendSummary {
  questionId: string
  claimed: boolean
  sent: number
  failed: number
  reason?: string
}

interface ClaimedResults {
  claimed: boolean
  reason?: string
  question?: string
  options?: unknown
  answer_count?: number
  results?: Record<string, number> | null
  recipients?: Array<{ email: string | null; answer: string | null }> | null
}

/** Claims and sends the "results are in" email for one question. Never throws. */
export async function sendPulseResults(questionId: string): Promise<PulseResultsSendSummary> {
  try {
    const admin = createPulseAdminClient()
    const { data, error } = await admin.rpc("claim_pulse_results_email", { p_question_id: questionId })
    if (error) {
      console.error(`[v0] pulse-results claim failed question=${questionId}:`, error)
      return { questionId, claimed: false, sent: 0, failed: 0, reason: "claim_error" }
    }

    const claim = (data ?? {}) as ClaimedResults
    if (!claim.claimed) {
      return { questionId, claimed: false, sent: 0, failed: 0, reason: claim.reason }
    }

    const recipients = (claim.recipients ?? [])
      .filter((r): r is { email: string; answer: string | null } => !!r?.email)
      .map((r) => ({ email: r.email, answer: r.answer ?? null }))

    const { sent, failed } = await sendPulseResultsEmails(
      {
        question: claim.question ?? "",
        options: toOptions(claim.options),
        answer_count: Number(claim.answer_count) || 0,
        results: claim.results ?? {},
      },
      recipients,
    )

    console.log(`[v0] pulse-results question=${questionId} sent=${sent} failed=${failed}`)
    return { questionId, claimed: true, sent, failed }
  } catch (error) {
    console.error(`[v0] pulse-results threw question=${questionId}:`, error)
    return { questionId, claimed: false, sent: 0, failed: 0, reason: "exception" }
  }
}

export function isUuid(value: string | null | undefined): value is string {
  return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
