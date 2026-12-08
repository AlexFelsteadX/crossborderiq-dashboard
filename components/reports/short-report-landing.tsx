import Link from "next/link"
import { Download, LogIn } from "lucide-react"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { Button } from "@/components/ui/button"
import { ReportAskBox } from "@/components/reports/report-ask-box"
import type { ReportViewer } from "@/components/reports/report-landing"
import type { ShortReportConfig } from "@/lib/reports/philadelphia-2026"

const CARD = "rounded-2xl border border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3"
const PRIMARY_BUTTON =
  "gap-2 bg-primary hover:bg-primary/90 transition-shadow hover:shadow-[0_0_24px_-4px_rgb(var(--brand-teal-rgb)_/_0.6)]"

type Props = {
  report: ShortReportConfig
  viewer: ReportViewer
  signInHref: string
}

export function ShortReportLanding({ report, viewer, signInHref }: Props) {
  // Same gate as the Warsaw page: only signed-in viewers get the PDF; signed-out viewers go to sign-in first.
  const downloadButton = viewer.signedIn ? (
    <Button asChild className={PRIMARY_BUTTON}>
      <a href={report.pdf.href} download={report.pdf.downloadFilename}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {report.downloadLabel}
      </a>
    </Button>
  ) : (
    <Button asChild className={PRIMARY_BUTTON}>
      <Link href={signInHref}>
        <Download className="h-4 w-4" aria-hidden="true" />
        {report.downloadLabel}
      </Link>
    </Button>
  )

  return (
    <div className="min-h-screen bg-brand-navy text-slate-100 flex flex-col overflow-x-hidden">
      <GlobalNav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 md:px-6 md:py-16">
        <Link
          href="/reports"
          className="mb-8 inline-flex text-sm text-slate-400 hover:text-primary underline-offset-4 hover:underline"
        >
          All reports
        </Link>

        <section aria-labelledby="report-title" className="flex flex-col gap-8 lg:flex-row lg:items-center lg:gap-12">
          <div className="block overflow-hidden rounded-xl shadow-[0_20px_50px_-15px_rgb(0_0_0_/_0.7)] ring-1 ring-white/5 lg:w-1/2">
            <img
              src={report.cover.src}
              alt={report.cover.alt}
              width={report.cover.width}
              height={report.cover.height}
              className="block h-auto w-full"
            />
          </div>
          <div className="flex flex-col gap-4 lg:w-1/2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-teal">{report.eyebrow}</p>
            <h1 id="report-title" className="text-4xl font-bold leading-tight text-balance md:text-5xl">
              {report.title}
            </h1>
            <p className="text-lg text-slate-300 text-pretty">{report.intro}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">{downloadButton}</div>
          </div>
        </section>

        <section aria-labelledby="findings-heading" className="mt-16 flex flex-col gap-6">
          <h2 id="findings-heading" className="text-2xl font-semibold text-balance md:text-3xl">
            {report.findings.title}
          </h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {report.findings.items.map((item) => (
              <li key={item} className={`${CARD} p-6`}>
                <p className="text-base leading-relaxed text-slate-200 text-pretty">{item}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="premium-heading" className="mt-16 flex flex-col gap-4">
          <h2 id="premium-heading" className="text-2xl font-semibold text-balance md:text-3xl">
            {report.premium.title}
          </h2>
          <p className="max-w-3xl leading-relaxed text-slate-300 text-pretty">{report.premium.text}</p>
          <div>
            <Button asChild className={PRIMARY_BUTTON}>
              <Link href={signInHref}>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {report.premium.button}
              </Link>
            </Button>
          </div>
          <ReportAskBox signedIn={viewer.signedIn} starterQuestions={report.starterQuestions} />
        </section>

        <p className="mt-10 border-t border-slate-800 pt-6 text-xs text-slate-500">{report.closingLine}</p>
      </main>
      <GlobalFooter />
    </div>
  )
}
