"use client"

import { useState, useEffect } from "react"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { Check, Star, Loader2, AlertCircle, ArrowDown, ChevronDown, Minus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PlanFaq } from "@/components/plan-faq"
import Link from "next/link"
import { globalWorkforceIntelligencePlan } from "@/lib/plans"
import { useAuth } from "@/hooks/use-auth"
import { signupForCheckoutPath } from "@/lib/checkout-intent"

type PathView = "corporate" | "vendor"
type PlanTier = "premium" | "vendor"

// Tier ladder used to decide the CTA state. Mirrors lib/tier-access.
const TIER_ORDER = ["free", "contributor", "premium", "vendor"] as const

const VENDOR_HASHES = ["vendor-access", "strategic-intelligence-partner"]
const COMPARE_HASH = "whats-the-difference"

const GME_EVENTS_URL = "https://globalmobilityexecutive.co/"

type CompareValue = boolean | string
type CompareRow = {
  label: string
  shared?: boolean
  free: CompareValue
  access: CompareValue
  member: CompareValue
  advisory: CompareValue
}

const FREE_SCORE_SIGNUP_PATH = "/login?mode=signup"

const CARD_BASE =
  "relative flex flex-col gap-6 rounded-2xl border p-6 lg:p-8 scroll-mt-24 md:row-span-5 md:grid md:grid-rows-subgrid"
const CARD_SIDE = "border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3"
const BADGE_SIDE =
  "inline-flex items-center text-xs font-medium bg-[#1a3344] text-slate-300 px-3 py-1 rounded-full border border-primary/20 whitespace-nowrap"
const PRICE_ROW = "flex items-baseline gap-2 flex-wrap"
const PRICE_TEXT = "text-3xl font-bold text-slate-100"
const PRICE_SLASH = "text-lg text-slate-400"
const PRICE_SUFFIX = "text-sm text-slate-400"
const FEATURE_ITEM = "flex items-start gap-3 text-[15px] leading-relaxed"
const COMPARE_LINK = "inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
const NOTES_ROW = "flex flex-col justify-end gap-2"
const NOTE_TEXT = "text-xs leading-relaxed text-slate-400 text-pretty"
const CTA_BUTTON = "w-full h-11"

const COMPARE_ROWS: CompareRow[] = [
  { label: "Your own score and market comparison", shared: true, free: true, access: true, member: true, advisory: true },
  { label: "This week's peer question: answer and see how other leaders responded", shared: true, free: true, access: true, member: true, advisory: true },
  { label: "Ask CBIQ", shared: true, free: "Weekly allowance", access: "Every day", member: "Every day", advisory: "Every day" },
  { label: "In-app score starter", shared: true, free: true, access: true, member: true, advisory: true },
  { label: "Sharing your MMI badge", shared: true, free: true, access: true, member: true, advisory: true },
  { label: "Ask your peers: post your own question", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Your score against your peer group", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Your Gaps, Explained, with a gap brief PDF", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "All 7 intelligence pillars (60+ question-level datasets)", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Year-on-Year trends across every metric", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Benchmarking filters (region, industry, company size, assignee population)", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Full Premium dashboard", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Full report library", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "Your score and market view, kept after access ends", shared: true, free: false, access: true, member: true, advisory: true },
  { label: "New data and members-only reports as they are released", free: false, access: false, member: true, advisory: true },
  { label: "Custom analysis requests", free: false, access: false, member: true, advisory: true },
  { label: "Annual analyst benchmarking briefing", free: false, access: false, member: true, advisory: true },
  { label: "Dedicated, named CBIQ analyst", free: false, access: false, member: false, advisory: true },
  { label: "Quarterly benchmark reviews", free: false, access: false, member: false, advisory: true },
  { label: "Two private virtual team sessions per year", free: false, access: false, member: false, advisory: true },
  { label: "Written annual benchmark briefing", free: false, access: false, member: false, advisory: true },
  { label: "Analyst access between sessions", free: false, access: false, member: false, advisory: true },
  { label: "Seats", free: false, access: "1", member: "1", advisory: "Up to 5" },
  { label: "Access duration", free: false, access: "30 days", member: "Continuous while subscribed", advisory: "Continuous while subscribed" },
  { label: "How to get it", free: false, access: "Every GME event, or the survey once per 12 months", member: "£995 / $1,295 per person per year", advisory: "£5,000 / $6,500 per year, limited to 10 organizations" },
]


function CompareCell({ value, highlight = false }: { value: CompareValue; highlight?: boolean }) {
  if (value === true) {
    return (
      <td className="p-4 text-center">
        <Check className="h-5 w-5 text-primary mx-auto" aria-hidden="true" />
        <span className="sr-only">Included</span>
      </td>
    )
  }
  if (value === false) {
    return (
      <td className="p-4 text-center">
        <Minus className="h-4 w-4 text-slate-600 mx-auto" aria-hidden="true" />
        <span className="sr-only">Not included</span>
      </td>
    )
  }
  return (
    <td className={`p-4 text-center text-xs font-medium ${highlight ? "text-primary" : "text-slate-400"}`}>{value}</td>
  )
}

export default function PricingPage() {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)
  const [view, setView] = useState<PathView>("corporate")
  const [actionError, setActionError] = useState<string | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)

  const { user, tier, loading: authLoading } = useAuth()

  // The vendor view is only reachable via its deep-link hashes; every other
  // address shows the corporate view. Re-evaluated when the hash changes.
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace("#", "")
      if (VENDOR_HASHES.includes(hash)) {
        setView("vendor")
      } else {
        setView("corporate")
        if (hash === COMPARE_HASH) setCompareOpen(true)
      }
    }
    applyHash()
    window.addEventListener("hashchange", applyHash)
    return () => window.removeEventListener("hashchange", applyHash)
  }, [])

  // Decide what the primary CTA for a paid plan should do, based on the
  // logged-in user's tier. Returns the label and the action to perform.
  type CtaAction = "signup" | "checkout" | "current" | "portal"
  const getCtaState = (planTier: PlanTier): { label: string; action: CtaAction } => {
    const joinLabel = planTier === "premium" ? "Become a member" : null
    if (!user) return { label: joinLabel ?? "Get Started", action: "signup" }
    const userTier = tier ?? "free"
    if (userTier === planTier) return { label: "Current plan", action: "current" }
    const userIdx = TIER_ORDER.indexOf(userTier as (typeof TIER_ORDER)[number])
    const planIdx = TIER_ORDER.indexOf(planTier)
    // Lower tier than the plan on offer → upgrade via Checkout.
    if (userIdx < planIdx) return { label: joinLabel ?? "Upgrade", action: "checkout" }
    // Already on a different (higher) paid tier → manage via Customer Portal.
    return { label: "Manage subscription", action: "portal" }
  }

  const handlePortal = async (plan: PlanTier) => {
    setActionError(null)
    setLoadingPlan(plan)
    try {
      const res = await fetch("/api/portal", { method: "POST" })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
        return
      }
      throw new Error(data.error || "Unable to open the billing portal")
    } catch (error) {
      console.error("Portal error:", error)
      setActionError("Something went wrong opening the billing portal. Please try again.")
      setLoadingPlan(null)
    }
  }

  // Route the CTA to the correct behaviour for the given plan.
  const handlePrimaryCta = (plan: PlanTier) => {
    const { action } = getCtaState(plan)
    if (action === "signup") {
      // Logged-out self-serve visitors (premium and vendor) carry a checkout intent
      // through signup so they can be sent straight to checkout once authenticated.
      // The tier value reuses the PlanTier/STRIPE_PLANS key exactly.
      window.location.href = signupForCheckoutPath(plan)
      return
    }
    if (action === "checkout") {
      handleCheckout(plan)
      return
    }
    if (action === "portal") {
      handlePortal(plan)
    }
  }

  const handleCheckout = async (plan: PlanTier) => {
    setActionError(null)
    setLoadingPlan(plan)
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
        return
      }
      throw new Error(data.error || "Unable to start checkout")
    } catch (error) {
      console.error("Checkout error:", error)
      setActionError("Something went wrong starting checkout. Please try again.")
      setLoadingPlan(null)
    }
  }

  return (
    <div className="min-h-screen bg-brand-navy flex flex-col relative">
      {/* Premium Dark Gradient Mesh Background - Same as homepage hero */}
      <div className="fixed inset-0 bg-brand-navy -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgb(var(--brand-teal-deep-rgb)_/_0.4),transparent)] -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_60%_40%_at_80%_60%,rgb(var(--brand-teal-deep-rgb)_/_0.15),transparent)] -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_50%_30%_at_10%_80%,rgb(var(--brand-teal-deep-rgb)_/_0.1),transparent)] -z-10" />

      <GlobalNav />

      <main className="flex-1 max-w-[1400px] mx-auto px-6 py-12 w-full">
        <div className={`text-center ${view === "corporate" ? "mb-16" : "mb-12"}`}>
          <h1 className="text-4xl font-bold text-slate-100 mb-4 text-balance">Pricing</h1>
          <p className="text-lg text-slate-300 text-pretty">
            {view === "corporate"
              ? "Ask the market, ask your peers, and see where your program stands."
              : "Membership for service providers."}
          </p>
        </div>

        {/* Corporate Access Section */}
        {view === "corporate" && (
          <div id="corporate-access" className="mb-20 scroll-mt-24">
            {/* md+: each card is a 5-row subgrid (header, price, features, notes, CTAs) so every row lines up across cards.
                On phones the highlighted membership card renders first (order-1); md+ restores source order. */}
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-x-6 md:gap-y-0 lg:gap-x-8 max-w-[1180px] mx-auto">
              {/* Card 1: 30-Day Premium Access, earned via the survey or a GME event */}
              <div id="free-access" className={`order-2 md:order-none ${CARD_BASE} ${CARD_SIDE}`}>
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className={BADGE_SIDE}>Contributor Reward</span>
                </div>
                <div className="pt-3">
                  <h3 className="text-xl font-semibold text-slate-100 mb-2">30-Day Premium Access</h3>
                  <p className="text-sm leading-relaxed text-slate-400 text-pretty">
                    Complete the Global Workforce Deployment survey, or register for any GME event, and get full
                    access for 30 days.
                  </p>
                </div>
                <div className={PRICE_ROW}>
                  <span className={PRICE_TEXT}>30 days</span>
                  <span className={PRICE_SUFFIX}>{"earned by contributing"}</span>
                </div>
                <div className="flex flex-col gap-5">
                  <ul className="flex flex-col gap-3">
                    {[
                      "Ask CBIQ: put any question to the market and get an answer with the number of responses behind it",
                      "This week's peer question, plus the option to ask your peers your own",
                      "Your score against your peer group, with your gaps explained",
                      "The full benchmark: every pillar, trend and filter",
                      "When it ends, you keep your score, your market view and a weekly Ask CBIQ allowance",
                    ].map((feature) => (
                      <li key={feature} className={`${FEATURE_ITEM} text-slate-300`}>
                        <Check className="h-4 w-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href="#whats-the-difference"
                    onClick={() => setCompareOpen(true)}
                    className={COMPARE_LINK}
                  >
                    See full comparison
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
                <div className={NOTES_ROW}>
                  <p className={NOTE_TEXT}>
                    Survey access renews once every 12 months. Every GME event earns a fresh 30 days.
                  </p>
                </div>
                <div className="flex flex-col justify-end gap-3">
                  <Button className={`${CTA_BUTTON} bg-primary hover:bg-primary/90`} asChild>
                    <Link href="/survey">Contribute to the survey</Link>
                  </Button>
                  <Button
                    variant="outline"
                    className={`${CTA_BUTTON} border-primary/40 bg-transparent text-slate-100 hover:bg-primary/10 hover:text-slate-100`}
                    asChild
                  >
                    <a href={GME_EVENTS_URL} target="_blank" rel="noopener noreferrer">
                      See upcoming events
                    </a>
                  </Button>
                </div>
              </div>

              {/* Card 2: Global Workforce Intelligence, highlighted */}
              <div
                id="global-workforce-intelligence"
                className={`order-1 md:order-none ${CARD_BASE} border-primary/60 bg-gradient-to-b from-[#103a4c] to-[#0c2433]`}
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-primary text-primary-foreground px-3 py-1 rounded-full border border-primary whitespace-nowrap">
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                    Most Popular
                  </span>
                </div>

                <div className="pt-3">
                  <h3 className="text-xl font-semibold text-slate-100 mb-2">{globalWorkforceIntelligencePlan.name}</h3>
                  <p className="text-sm leading-relaxed text-slate-300 text-pretty">
                    {globalWorkforceIntelligencePlan.description}
                  </p>
                </div>

                <div className={PRICE_ROW}>
                  <span className={PRICE_TEXT}>£995</span>
                  <span className={PRICE_SLASH}>/</span>
                  <span className={PRICE_TEXT}>$1,295</span>
                  <span className={PRICE_SUFFIX}>per person per year</span>
                </div>

                <div className="flex flex-col gap-5">
                  <ul className="flex flex-col gap-3">
                    {[
                      "Everything in 30-Day Premium Access, all year",
                      "Ask CBIQ every day, with answers that take your own program into account",
                      "Ask your peers: post your own question and see how other leaders respond",
                      "Custom analysis: request a bespoke peer cut from the CBIQ team",
                      "Annual analyst briefing: a yearly 1:1 on your segment",
                      "New data and members-only reports as they are released",
                    ].map((feature) => (
                      <li key={feature} className={`${FEATURE_ITEM} text-slate-100`}>
                        <Check className="h-4 w-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href="#whats-the-difference"
                    onClick={() => setCompareOpen(true)}
                    className={COMPARE_LINK}
                  >
                    See full comparison
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className={NOTES_ROW}>
                  <p className={NOTE_TEXT}>
                    Current pricing will increase as additional intelligence datasets, benchmarking studies and
                    premium reports are released.
                  </p>
                  {actionError && loadingPlan !== "premium" && (
                    <p role="alert" className="flex items-center gap-1.5 text-xs leading-relaxed text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {actionError}
                    </p>
                  )}
                </div>

                <div className="flex flex-col justify-end">
                  {(() => {
                    const cta = getCtaState("premium")
                    return (
                      <Button
                        className={`${CTA_BUTTON} bg-primary hover:bg-primary/90 text-primary-foreground font-semibold`}
                        onClick={() => handlePrimaryCta("premium")}
                        disabled={authLoading || loadingPlan === "premium" || cta.action === "current"}
                      >
                        {loadingPlan === "premium" ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Loading...
                          </>
                        ) : (
                          cta.label
                        )}
                      </Button>
                    )
                  })()}
                </div>
              </div>

              {/* Card 3: CBIQ Advisory, contact-only */}
              <div id="cbiq-advisory" className={`order-3 md:order-none ${CARD_BASE} ${CARD_SIDE}`}>
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className={BADGE_SIDE}>Limited availability</span>
                </div>
                <div className="pt-3">
                  <h3 className="text-xl font-semibold text-slate-100 mb-2">CBIQ Advisory</h3>
                  <p className="text-sm leading-relaxed text-slate-400 text-pretty">
                    {"Premium gives you the benchmark. Advisory gives you a dedicated analyst who knows your program's place in it."}
                  </p>
                </div>
                <div className={PRICE_ROW}>
                  <span className={PRICE_TEXT}>£5,000</span>
                  <span className={PRICE_SLASH}>/</span>
                  <span className={PRICE_TEXT}>$6,500</span>
                  <span className={PRICE_SUFFIX}>per year</span>
                </div>
                <ul className="flex flex-col gap-3">
                  {[
                    "Everything in Global Workforce Intelligence, for up to 5 team seats",
                    "A dedicated, named CBIQ analyst across the year",
                    "Quarterly benchmark reviews: four 60-minute sessions on your position against peers, covering what moved and what it means",
                    "Two exclusive 90-minute virtual team sessions per year, private to your organization, on the topics you choose",
                    "Your annual benchmark briefing: a written, board-ready report of your segment's signature findings, every figure stated with its base",
                    "Analyst access between sessions: benchmark-interpretation questions answered within two business days",
                  ].map((feature) => (
                    <li key={feature} className={`${FEATURE_ITEM} text-slate-300`}>
                      <Check className="h-4 w-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className={NOTES_ROW}>
                  <p className={NOTE_TEXT}>Limited to 10 organizations.</p>
                  <p className={NOTE_TEXT}>
                    Benchmark interpretation only, not implementation consulting or vendor selection. Billed annually.
                  </p>
                </div>
                <div className="flex flex-col justify-end">
                  <Button className={`${CTA_BUTTON} bg-primary hover:bg-primary/90`} asChild>
                    <a href="mailto:crossborderiq@gemevents.co?subject=CBIQ%20Advisory">Talk to us</a>
                  </Button>
                </div>
              </div>
            </div>

            <div className="max-w-[1180px] mx-auto mt-14">
              <div className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-brand-navy-2/60 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-base font-semibold text-slate-100">{"See your program's score. Yours to keep."}</p>
                  <p className="mt-1 text-sm text-slate-300">
                    Answer 8 questions and get your Mobility Maturity Index against the whole market in about 2 minutes.
                  </p>
                </div>
                <Button asChild variant="outline" className="shrink-0 border-primary/40 text-slate-100 hover:bg-primary/10">
                  <Link href={user ? "/premium-dashboard" : FREE_SCORE_SIGNUP_PATH}>Get my score</Link>
                </Button>
              </div>
            </div>

            {/* Plan comparison matrix, collapsed by default. "See full comparison" links open it. */}
            <section
              id="whats-the-difference"
              aria-labelledby="compare-heading"
              className="max-w-4xl mx-auto mt-20 scroll-mt-24"
            >
              <h3 id="compare-heading" className="text-xl font-semibold text-slate-100 mb-2 text-center">
                Compare plans
              </h3>
              <p className="text-sm text-slate-400 mb-6 text-center text-pretty">
                Every feature listed once, with what sets each plan apart at the bottom.
              </p>
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-expanded={compareOpen}
                  aria-controls="compare-plans-table"
                  onClick={() => setCompareOpen((open) => !open)}
                  className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-brand-navy-2/60 px-5 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Compare plans in detail
                  <ChevronDown
                    className={`h-4 w-4 text-primary transition-transform motion-reduce:transition-none ${compareOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div id="compare-plans-table" hidden={!compareOpen} className="mt-6">
                {/* Relative wrapper so the mobile scroll-fade stays put while the table scrolls. */}
                <div className="relative">
                  <div className="rounded-2xl border border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3 overflow-x-auto shadow-[0_0_40px_-12px_rgb(var(--brand-teal-rgb)_/_0.25)]">
                    <table className="w-full min-w-[760px]">
                      <caption className="sr-only">Feature comparison of Starter, 30-Day Access, Member and Advisory plans</caption>
                      <thead>
                        <tr className="border-b border-primary/20">
                          <th scope="col" className="text-left p-4 text-sm font-medium text-slate-100">
                            Feature
                          </th>
                          <th scope="col" className="text-center p-4 text-sm font-medium text-slate-100 whitespace-nowrap">
                            Starter
                          </th>
                          <th scope="col" className="text-center p-4 text-sm font-medium text-slate-100 whitespace-nowrap">
                            30-Day Access
                          </th>
                          <th scope="col" className="text-center p-4 text-sm font-semibold text-primary whitespace-nowrap">
                            Member
                          </th>
                          <th scope="col" className="text-center p-4 text-sm font-medium text-slate-100 whitespace-nowrap">
                            Advisory
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-primary/10">
                        {COMPARE_ROWS.map((row) => (
                          <tr
                            key={row.label}
                            className={
                              row.shared
                                ? "hover:bg-brand-navy/40 transition-colors"
                                : "bg-primary/[0.07] hover:bg-primary/10 transition-colors"
                            }
                          >
                            <th
                              scope="row"
                              className={`p-4 text-left text-sm font-normal ${row.shared ? "text-slate-300" : "text-slate-100"}`}
                            >
                              {row.label}
                            </th>
                            <CompareCell value={row.free} />
                            <CompareCell value={row.access} />
                            <CompareCell value={row.member} highlight />
                            <CompareCell value={row.advisory} />
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div
                    aria-hidden="true"
                    className="md:hidden pointer-events-none absolute inset-y-0 right-0 w-12 rounded-r-2xl bg-gradient-to-l from-brand-navy-3 to-transparent"
                  />
                </div>
                <p className="md:hidden mt-2 text-center text-xs text-slate-500">Swipe to compare all three plans →</p>
              </div>
            </section>

            <PlanFaq />
          </div>
        )}

        {/* Vendor Access Section */}
        {view === "vendor" && (
          <div id="vendor-access" className="mb-12 scroll-mt-24">
            <div className="text-center mb-10">
              <h2 className="text-2xl font-semibold text-slate-100 mb-3">Vendor Access</h2>
              <p className="text-slate-300">Market intelligence for immigration, relocation and mobility providers.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto items-stretch">
              {/* Vendor Intelligence Card */}
              <div className="flex flex-col rounded-2xl border border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3 p-6 shadow-[0_0_40px_-12px_rgb(var(--brand-teal-rgb)_/_0.2)]">
                <div className="mb-6">
                  <h3 className="text-lg font-medium text-slate-100 mb-1">Vendor Intelligence</h3>
                  <p className="text-xs text-slate-400 mb-4">Market intelligence for service providers</p>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-100">£9,950</span>
                    <span className="text-sm text-slate-400">per year</span>
                  </div>
                  <p className="text-sm text-slate-400 mt-1">$12,950 per year</p>
                </div>
                <ul className="space-y-3 mb-6">
                  {[
                    "Market Opportunity Score™ — composite demand signal across operational pressure, transformation, AI and technology intent",
                    "Established vs Emerging Service Demand — what organizations outsource today and what they're actively exploring",
                    "Demand Pipeline — near-term service-review, policy-refresh and technology-evaluation activity",
                    "Commercial Intelligence across all vendor pillars — Investment Priorities, Market Demand, Technology Demand, Global Expansion Demand, Transformation Activity and Sustainable Service Demand",
                    "Segment all intelligence by Region, Industry and Company size",
                    "Full Global Workforce Intelligence dashboard included",
                    "Bi-Annual Executive Summary",
                    "Includes 5 sponsored Client Intelligence Passes",
                    "Full report library — including members-only reports",
                  ].map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                      <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  {(() => {
                    const cta = getCtaState("vendor")
                    return (
                      <Button
                        className="w-full bg-primary hover:bg-primary/90"
                        onClick={() => handlePrimaryCta("vendor")}
                        disabled={authLoading || loadingPlan === "vendor" || cta.action === "current"}
                      >
                        {loadingPlan === "vendor" ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Loading...
                          </>
                        ) : (
                          cta.label
                        )}
                      </Button>
                    )
                  })()}

                  {actionError && loadingPlan !== "vendor" && (
                    <p className="flex items-center justify-center gap-1.5 text-xs text-red-400 mt-3">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {actionError}
                    </p>
                  )}
                </div>
              </div>

              {/* Strategic Intelligence Partner Card */}
              <div
                id="strategic-intelligence-partner"
                className="flex flex-col rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3 p-6 relative shadow-[0_0_60px_-10px_rgb(var(--brand-teal-rgb)_/_0.4)] scroll-mt-24"
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1 text-xs font-medium bg-primary text-primary-foreground px-3 py-1 rounded-full">
                    <Star className="h-3 w-3 fill-current" />
                    Recommended
                  </span>
                </div>
                <div className="mb-6 pt-2">
                  <h3 className="text-lg font-medium text-slate-100 mb-1">Strategic Intelligence Partner</h3>
                  <p className="text-xs text-slate-400 mb-4">Premium partnership for market leaders</p>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-100">£25,000</span>
                    <span className="text-sm text-slate-400">per year</span>
                  </div>
                  <p className="text-sm text-slate-400 mt-1">$32,500 per year</p>
                </div>
                <ul className="space-y-3 mb-6">
                  {[
                    "Market Opportunity Score™ — composite demand signal across operational pressure, transformation, AI and technology intent",
                    "Established vs Emerging Service Demand — what organizations outsource today and what they're actively exploring",
                    "Demand Pipeline — near-term service-review, policy-refresh and technology-evaluation activity",
                    "Commercial Intelligence across all vendor pillars — Investment Priorities, Market Demand, Technology Demand, Global Expansion Demand, Transformation Activity and Sustainable Service Demand",
                    "Segment all intelligence by Region, Industry and Company size",
                    "Full Global Workforce Intelligence dashboard included",
                    "Bi-Annual Executive Summary",
                    "Includes 10 sponsored Client Intelligence Passes",
                    "Full report library — including members-only reports",
                  ].map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                      <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className="mb-6">
                  <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-3">
                    Plus, exclusively for partners:
                  </p>
                  <ul className="space-y-3">
                    {[
                      "2 Bespoke Virtual Executive Events",
                      "Strategic Partner Recognition",
                    ].map((feature, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                        <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-auto">
                  <Button className="w-full bg-primary hover:bg-primary/90" asChild>
                    <a href="mailto:crossborderiq@gemevents.co">Contact Team</a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contact Section */}
        <div className="mt-16 text-center">
          <p className="text-sm text-slate-400">
            Need a custom solution?{" "}
            <a href="mailto:crossborderiq@gemevents.co?subject=CBIQ%20enquiry" className="text-primary hover:underline">
              Contact us
            </a>{" "}
            for enterprise pricing and bespoke intelligence packages.
          </p>
        </div>
      </main>

      <GlobalFooter />
    </div>
  )
}
