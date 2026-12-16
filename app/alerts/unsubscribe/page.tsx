import { verifyRfpUnsubscribeToken } from "@/lib/rfp-alert-links"
import { PulseCard } from "@/app/pulse/pulse-card"
import { AlertsUnsubscribeClient } from "./unsubscribe-client"

export const dynamic = "force-dynamic"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

export default async function AlertsUnsubscribePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const e = first(params.e)
  const t = first(params.t)

  if (!verifyRfpUnsubscribeToken(e, t)) {
    return (
      <PulseCard>
        <h1 className="text-xl font-semibold text-slate-50 text-balance">This link is not valid</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          The link may have been changed or copied incompletely. Please use the unsubscribe link in your email again.
        </p>
      </PulseCard>
    )
  }

  return <AlertsUnsubscribeClient e={e!} t={t!} />
}
