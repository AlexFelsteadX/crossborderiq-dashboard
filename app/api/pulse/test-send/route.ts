import { timingSafeEqual } from "crypto"
import { sendPulseEmails } from "@/lib/pulse-email"
import { getPulseQuestion, isUuid } from "@/lib/pulse-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function keyMatches(key: string | null): boolean {
  const secret = process.env.PULSE_TEST_KEY
  if (!secret || !key) return false
  const a = Buffer.from(key)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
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

  const { sent, failed } = await sendPulseEmails(question, [to])
  return Response.json({ ok: failed === 0, question: question.id, to, sent, failed })
}
