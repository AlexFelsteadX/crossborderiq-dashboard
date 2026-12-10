import type { PreviewLeader } from "@/lib/hr-leader-dashboard"

export function HrLeadersHeader() {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-teal)]">People 1st HR Intelligence</p>
      <h1 className="text-2xl font-bold leading-tight text-slate-100 text-balance lg:text-3xl">HR leader dashboard</h1>
      <p className="text-sm text-slate-400">Data powered by CBIQ</p>
    </div>
  )
}

export function StaffNotice({
  leaders,
  loading,
  failed,
  value,
  onChange,
}: {
  leaders: PreviewLeader[]
  loading: boolean
  failed: boolean
  value: string | null
  onChange: (ref: string | null) => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-medium">Staff preview. Live data. Not visible to leaders yet.</p>
      <div className="flex flex-col gap-1 sm:items-end">
        <div className="flex items-center gap-2">
          <label htmlFor="view-as" className="shrink-0 text-amber-100">
            View as
          </label>
          <select
            id="view-as"
            value={value ?? ""}
            disabled={loading}
            onChange={(e) => onChange(e.target.value || null)}
            className="max-w-72 rounded-md border border-amber-500/40 bg-brand-navy px-2 py-1.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400/60 disabled:opacity-60"
          >
            <option value="">No leader selected</option>
            {value && !leaders.some((l) => l.ref === value) && <option value={value}>{value}</option>}
            {leaders.map((l) => (
              <option key={l.ref} value={l.ref}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        {failed && <p className="text-xs text-amber-300">Could not load the leader list.</p>}
      </div>
    </div>
  )
}
