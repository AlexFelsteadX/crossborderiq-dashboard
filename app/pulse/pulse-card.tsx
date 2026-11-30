import Link from "next/link"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"

export const COMMUNITY_SIGN_IN_HREF = `/login?next=${encodeURIComponent("/premium-dashboard?tab=community")}`

export function PulseCard({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-xl border border-primary/20 bg-brand-navy-2/70 p-6 shadow-sm md:p-8">{children}</section>
  )
}

export function CommunityButton() {
  return (
    <Button asChild size="lg" className="mt-8 w-full sm:w-auto">
      <Link href={COMMUNITY_SIGN_IN_HREF}>See what else leaders are asking</Link>
    </Button>
  )
}

export function PulseMessage({ title, body }: { title: string; body: string }) {
  return (
    <PulseCard>
      <h1 className="text-xl font-semibold text-slate-50 text-balance">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">{body}</p>
      <CommunityButton />
    </PulseCard>
  )
}
