import "server-only"
import { createClient } from "@supabase/supabase-js"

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

export const PULSE_QUESTION_COLUMNS = "id,question_text,options,submitter_industry"

export function toPulseQuestionRow(data: {
  id: string
  question_text: string
  options: unknown
  submitter_industry: string | null
}): PulseQuestionRow {
  return {
    id: data.id,
    question: data.question_text,
    options: toOptions(data.options),
    submitter_industry: data.submitter_industry ?? null,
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

export function isUuid(value: string | null | undefined): value is string {
  return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
