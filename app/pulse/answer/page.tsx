import { verifyAnswerToken } from "@/lib/pulse-links"
import { isUuid } from "@/lib/pulse-server"
import { PulseMessage } from "../pulse-card"
import { PulseAnswerClient } from "./answer-client"
import { INVALID_LINK } from "./messages"

export const dynamic = "force-dynamic"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

export default async function PulseAnswerPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const q = first(params.q)
  const e = first(params.e)
  const a = first(params.a)
  const t = first(params.t)

  // Verify only. The answer is recorded by a POST from the browser so link scanners never count a vote.
  const email = isUuid(q) && !!a && /^\d+$/.test(a) ? verifyAnswerToken(q, e, t) : null
  if (!email) return <PulseMessage {...INVALID_LINK} />

  return <PulseAnswerClient q={q!} e={e!} a={a!} t={t!} email={email} />
}
