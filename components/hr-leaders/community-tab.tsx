import { CARD_CLASS } from "@/components/hr-preview/ui"

export function CommunityTab() {
  return (
    <div className="flex justify-center py-6">
      <section className={`${CARD_CLASS} flex max-w-xl flex-col items-center gap-3 px-8 py-10 text-center`}>
        <h2 className="text-xl font-semibold text-slate-100 text-balance">Community is coming soon</h2>
        <p className="text-sm leading-relaxed text-slate-400 text-pretty">
          A place to put a question to fellow HR leaders, answer theirs in one click, and see where your peers stand.
          Every answer stays anonymous.
        </p>
      </section>
    </div>
  )
}
