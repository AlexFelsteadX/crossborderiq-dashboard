import { verifyUnsubscribeToken } from "@/lib/pulse-links"
import { PulseMessage } from "../pulse-card"
import { INVALID_LINK } from "../answer/messages"
import { UnsubscribeClient } from "./unsubscribe-client"

export const dynamic = "force-dynamic"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

export default async function PulseUnsubscribePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const e = first(params.e)
  const t = first(params.t)

  if (!verifyUnsubscribeToken(e, t)) return <PulseMessage {...INVALID_LINK} />

  return <UnsubscribeClient e={e!} t={t!} />
}
