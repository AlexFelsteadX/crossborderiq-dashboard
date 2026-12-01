import { after } from "next/server"
import { verifyAnswerToken } from "@/lib/pulse-links"
import { createPulseAdminClient, getPulseQuestion, isUuid, sendPulseResults } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  let body: { q?: string; e?: string; a?: string | number; t?: string }
  try {
    body = await req.json()
  } catch {
    return Response.json({ ok: false, error: "invalid_link" }, { status: 400 })
  }

  const questionId = typeof body.q === "string" ? body.q : null
  if (!isUuid(questionId)) return Response.json({ ok: false, error: "invalid_link" }, { status: 400 })

  const email = verifyAnswerToken(questionId, body.e, body.t)
  if (!email) return Response.json({ ok: false, error: "invalid_link" }, { status: 403 })

  const index = Number(body.a)
  const { question, error: lookupError } = await getPulseQuestion(questionId)
  if (lookupError) return Response.json({ ok: false, error: "db_error", detail: lookupError }, { status: 500 })
  if (!question) return Response.json({ ok: false, error: "not_available" }, { status: 404 })
  if (!Number.isInteger(index) || index < 0 || index >= question.options.length) {
    return Response.json({ ok: false, error: "invalid_answer" }, { status: 400 })
  }

  const admin = createPulseAdminClient()
  const { data, error } = await admin.rpc("answer_pulse_by_email", {
    p_question_id: questionId,
    p_email: email,
    p_answer: question.options[index],
  })

  if (error || !data) {
    console.error("[v0] answer_pulse_by_email failed:", error)
    return Response.json({ ok: false, error: "server_error" }, { status: 500 })
  }

  const answerCount = Number((data as { answer_count?: unknown }).answer_count)
  if (Number.isFinite(answerCount) && answerCount >= 10) {
    after(() => sendPulseResults(questionId))
  }

  return Response.json(data)
}
