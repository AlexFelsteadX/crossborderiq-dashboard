import type { Metadata } from "next"
import Image from "next/image"

export const metadata: Metadata = {
  title: "Pipeline alerts | CBIQ",
  robots: { index: false, follow: false },
}

export default function AlertsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-brand-navy text-slate-100">
      <header className="border-b border-slate-700/50 px-5 py-4">
        <div className="mx-auto flex max-w-xl items-center">
          <Image src="/cbiq-lockup-transparent.png" alt="CBIQ" width={112} height={28} className="h-7 w-auto" priority />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-8 md:py-12">{children}</main>
    </div>
  )
}
