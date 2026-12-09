import Anthropic from "@anthropic-ai/sdk"
import { createClient } from "@/lib/supabase/server"
import { isVendorEmail } from "@/lib/vendor-domains"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

// Same model setting as the Ask CBIQ route.
const MODEL = process.env.ASK_CBIQ_MODEL?.trim() || "claude-haiku-4-5-20251001"

const QUESTION_MIN = 15
const QUESTION_MAX = 300
const OPTION_MAX = 60
const SUGGESTED_MAX = 3
const SUGGESTED_MIN = 2
const FIXED_OPTIONS = ["Something else", "Not sure"]
const RESERVED = new Set(["other", "something else", "not sure", "none"])
const FAILED = "Could not suggest answers. Please write your own."

const SYSTEM_PROMPT = `You draft answer options for a peer poll that a Global Mobility leader will post to other Global Mobility leaders.
Return exactly 3 short answer options for the question, as a JSON array of strings and nothing else.
Rules:
- Each option is 60 characters or fewer.
- Options are distinct, do not overlap, and together cover the most likely real answers a Global Mobility leader would give.
- Plain US English. No em dashes. No numbering. No trailing periods.
- Never invent or add a company, vendor or person name. Only use a name if it is already in the question.
- Do not include "Other", "Something else", "Not sure" or "None" options. Those are added separately.`

function json(body: unknown, status: number) {
  return Response.json(body, { status })
}

function parseOptions(text: string): string[] {
  const start = text.indexOf("[")
  const end = text.lastIndexOf("]")
  if (start === -1 || end <= start) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const seen = new Set<string>()
  const options: string[] = []
  for (const item of parsed) {
    if (typeof item !== "string") continue
    const cleaned = item
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/^\s*(\d+[.)]|[-*])\s+/, "")
      .trim()
      .replace(/\.+$/, "")
      .trim()
      .slice(0, OPTION_MAX)
      .trim()
    const key = cleaned.toLowerCase()
    if (!cleaned || seen.has(key) || RESERVED.has(key)) continue
    seen.add(key)
    options.push(cleaned)
    if (options.length === SUGGESTED_MAX) break
  }
  return options
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: "Please sign in to suggest answers." }, 401)

  const { data: tierData } = await supabase.rpc("current_tier")
  const corporateTier = tierData === "premium" || tierData === "free" || tierData === "contributor"
  if (tierData === "vendor" || !corporateTier || isVendorEmail(user.email ?? "")) {
    return json({ error: "Suggested answers are only available to corporate members." }, 403)
  }

  let body: { question?: unknown }
  try {
    body = await request.json()
  } catch {
    return json({ error: "Invalid request body." }, 400)
  }
  const question = typeof body.question === "string" ? body.question.trim() : ""
  if (question.length < QUESTION_MIN || question.length > QUESTION_MAX) {
    return json({ error: `Questions need ${QUESTION_MIN} to ${QUESTION_MAX} characters to suggest answers.` }, 400)
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return json({ error: FAILED }, 502)

  try {
    const anthropic = new Anthropic({ apiKey })
    const res = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 200,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Question: ${question}` }],
    })
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
    const options = parseOptions(text)
    if (options.length < SUGGESTED_MIN) return json({ error: FAILED }, 502)
    return json({ options: [...options, ...FIXED_OPTIONS] }, 200)
  } catch (err) {
    console.error("[pulse/suggest-options] model call failed:", err instanceof Error ? err.name : "unknown")
    return json({ error: FAILED }, 502)
  }
}
