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

export async function getPulseQuestion(questionId: string): Promise<PulseQuestionRow | null> {
  const admin = createPulseAdminClient()
  const { data, error } = await admin
    .from("pulse_questions")
    .select("id,question,options,submitter_industry")
    .eq("id", questionId)
    .maybeSingle()
  if (error || !data) return null
  return {
    id: data.id,
    question: data.question,
    options: toOptions(data.options),
    submitter_industry: data.submitter_industry ?? null,
  }
}

export function isUuid(value: string | null | undefined): value is string {
  return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
