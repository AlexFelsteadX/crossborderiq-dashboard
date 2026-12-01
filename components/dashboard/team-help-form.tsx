"use client"

import { TEAM_NOTE_MAX, TEAM_TOPIC_MAX } from "@/lib/ask-cbiq-signals"

export const TEAM_MESSAGES = {
  success: "Thanks. The team will reply by email to discuss what you need.",
  already: "You have already sent this request. The team will be in touch by email.",
  daily_limit: "You have reached today's limit for requests. Please try again tomorrow.",
  topic: "Please tell us in a few words what you need help with.",
  error: "Sorry, this is not available right now.",
} as const

export type TeamHelpFields = {
  topic: string
  note: string
  sending: boolean
  error: string | null
}

export type TeamHelpResult = { outcome: string } | { topicError: string }

export async function postTeamHelp({
  topic,
  note,
  question,
}: {
  topic: string
  note: string
  question: string
}): Promise<TeamHelpResult> {
  try {
    const res = await fetch("/api/team-help", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, note, question }),
    })
    const body = (await res.json().catch(() => null)) as
      | { ok: true; already_requested?: boolean }
      | { ok: false; error?: string }
      | null
    if (body?.ok) return { outcome: body.already_requested ? TEAM_MESSAGES.already : TEAM_MESSAGES.success }
    if (body?.error === "daily_limit") return { outcome: TEAM_MESSAGES.daily_limit }
    if (body?.error === "topic") return { topicError: TEAM_MESSAGES.topic }
    return { outcome: TEAM_MESSAGES.error }
  } catch {
    return { outcome: TEAM_MESSAGES.error }
  }
}

const SOLID_BUTTON =
  "inline-flex items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-brand-navy-3 transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-not-allowed disabled:opacity-40"
const FIELD =
  "w-full rounded-lg border border-slate-700/60 bg-brand-navy-3/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary/50 focus:outline-none disabled:opacity-60"

export function TeamHelpForm({
  idPrefix,
  form,
  topicPlaceholder,
  onChange,
  onSubmit,
  onCancel,
}: {
  idPrefix: string
  form: TeamHelpFields
  topicPlaceholder?: string
  onChange: (form: TeamHelpFields) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  const errorId = `${idPrefix}-error`
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${idPrefix}-topic`} className="text-xs font-medium text-slate-200">
            What do you need help with?
          </label>
          <span className="text-xs tabular-nums text-slate-500">
            {form.topic.length}/{TEAM_TOPIC_MAX}
          </span>
        </div>
        <input
          id={`${idPrefix}-topic`}
          type="text"
          value={form.topic}
          maxLength={TEAM_TOPIC_MAX}
          required
          disabled={form.sending}
          placeholder={topicPlaceholder}
          aria-invalid={form.error ? true : undefined}
          aria-describedby={form.error ? errorId : undefined}
          onChange={(e) => onChange({ ...form, topic: e.target.value, error: null })}
          className={FIELD}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${idPrefix}-note`} className="text-xs font-medium text-slate-200">
            Anything else we should know? (optional)
          </label>
          <span className="text-xs tabular-nums text-slate-500">
            {form.note.length}/{TEAM_NOTE_MAX}
          </span>
        </div>
        <textarea
          id={`${idPrefix}-note`}
          value={form.note}
          maxLength={TEAM_NOTE_MAX}
          rows={3}
          disabled={form.sending}
          onChange={(e) => onChange({ ...form, note: e.target.value })}
          className={`${FIELD} resize-none`}
        />
      </div>
      {form.error && (
        <p id={errorId} role="alert" className="text-xs leading-relaxed text-red-300">
          {form.error}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={!form.topic.trim() || form.sending} className={SOLID_BUTTON}>
          {form.sending ? "Sending…" : "Send request"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={form.sending}
          className="text-sm text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
