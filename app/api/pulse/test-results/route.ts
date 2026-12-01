import { timingSafeEqual } from "crypto"
import { sendPulseResultsEmails } from "@/lib/pulse-email"
import { createPulseAdminClient, getPulseQuestion, isUuid } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const SAMPLE_TOTAL = 20
const TEST_SUBJECT_PREFIX = "[TEST, sample figures]"

function keyMatches(key: string | null): boolean {
  const secret = process.env.PULSE_TEST_KEY
  if (!secret || !key) return false
  const a = Buffer.from(key)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Descending sample split across the options that always adds up to SAMPLE_TOTAL. */
function sampleCounts(options: string[]): Record<string, number> {
  const n = options.length
  if (n === 0) return {}
  const weights = options.map((_, i) => n - i)
  const weightSum = weights.reduce((s, w) => s + w, 0)
  const counts = weights.map((w) => Math.floor((w / weightSum) * SAMPLE_TOTAL))
  counts[0] += SAMPLE_TOTAL - counts.reduce((s, c) => s + c, 0)
  return Object.fromEntries(options.map((o, i) => [o, counts[i]]))
}

async function realCounts(questionId: string, options: string[]) {
  const admin = createPulseAdminClient()
  const { data, error } = await admin.from("pulse_answers").select("answer_option").eq("question_id", questionId)
  if (error) {
    console.error("[v0] test-results answer lookup failed:", error)
    return null
  }
  const counts: Record<string, number> = Object.fromEntries(options.map((o) => [o, 0]))
  for (const row of (data ?? []) as Array<{ answer_option: string | null }>) {
    if (row.answer_option && row.answer_option in counts) counts[row.answer_option] += 1
  }
  const total = (data ?? []).length
  return { counts, total }
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  if (!keyMatches(url.searchParams.get("key"))) return new Response("Unauthorized", { status: 401 })

  const questionId = url.searchParams.get("q")
  if (!isUuid(questionId)) return Response.json({ ok: false, error: "invalid_question_id" }, { status: 400 })

  const to = process.env.PULSE_TEST_EMAIL
  if (!to) return Response.json({ ok: false, error: "PULSE_TEST_EMAIL is not set" }, { status: 500 })

  const { question, error } = await getPulseQuestion(questionId)
  if (error) return Response.json({ ok: false, error: "db_error", detail: error }, { status: 500 })
  if (!question) return Response.json({ ok: false, error: "question_not_found" }, { status: 404 })

  const real = await realCounts(question.id, question.options)
  const useReal = !!real && real.total >= 10

  const { sent, failed } = await sendPulseResultsEmails(
    {
      question: question.question,
      options: question.options,
      answer_count: useReal ? real.total : SAMPLE_TOTAL,
      results: useReal ? real.counts : sampleCounts(question.options),
    },
    [{ email: to, answer: question.options[0] ?? null }],
    useReal ? "" : TEST_SUBJECT_PREFIX,
  )

  return Response.json({
    ok: failed === 0,
    question: question.id,
    to,
    figures: useReal ? "real" : "sample",
    real_answer_count: real?.total ?? null,
    sent,
    failed,
  })
}
