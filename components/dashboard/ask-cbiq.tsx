"use client"

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react"
import { createPortal } from "react-dom"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import Link from "next/link"
import { ArrowRight, ArrowUp, FileSearch, Lock, MessageSquareText, RotateCcw, X, type LucideIcon } from "lucide-react"
import { UNLOCK_HREF, UNLOCK_LINE } from "@/components/dashboard/locked-panel"
import { ASK_INPUT_LABEL as INLINE_INPUT_LABEL, useRotatingExample } from "@/components/dashboard/use-rotating-example"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  PARTNER_NOTE_MAX,
  PARTNER_SERVICE_AREAS,
  SIGNALS_SEPARATOR,
  TEAM_HELP_BUTTON_LABEL,
  TEAM_HELP_LINE,
  TEAM_NOTE_MAX,
  TEAM_TOPIC_MAX,
  isPartnerServiceArea,
  providerListLabel,
  validateSignals,
  type AskSignals,
  type PartnerServiceArea,
  type PeerQuestionDraft,
} from "@/lib/ask-cbiq-signals"

const MAX_HISTORY_TURNS = 10
const MEMBERS_ONLY_MESSAGE = "Ask CBIQ is available to vendor members."
const NETWORK_ERROR_MESSAGE = "Couldn’t reach Ask CBIQ. Check your connection and try again."

const LOCKED_INPUT_LINE = "Ask the benchmark anything. Included with 30-day access."

const SURVEY_HREF = "/survey"
const USED_UP_HEADING = "You have used your questions for this week"
const USED_UP_LINE = "Complete the 2027 survey for 30 days of full access to the benchmark."

type ChatPeriod = "day" | "week"

export const VENDOR_STARTER_QUESTIONS = [
  "Which organizations in Europe are considering an RFP?",
  "What are the biggest pressures on programs that outsource relocation?",
  "How does demand for my services differ by company size?",
]

export const CORPORATE_STARTER_QUESTIONS = [
  "How does my program compare to my peers?",
  "What share of the market outsources immigration?",
  "How has AI adoption moved since 2025?",
]

interface AskCbiqProps {
  starterQuestions?: string[]
  /** Shown for 401/403 responses. Pass null to display the route's error message verbatim. */
  forbiddenMessage?: string | null
  /** Free-tier preview: drawer opens, but chips are disabled and no request is ever sent. */
  locked?: boolean
  /** Corporate member without Premium: weekly question allowance instead of a daily one. */
  limited?: boolean
  /** Corporate only: footer link and inline chips for requesting a custom analysis. */
  customAnalysis?: boolean
  /** Opens the drawer on mount with this question typed in (not sent). */
  initialQuestion?: string
  /** Opens the drawer from outside and sends this question. A new id triggers a new send. */
  askRequest?: { id: number; question: string } | null
  /** Corporate only: lets a reply's peer poll draft be handed to the Community ask form. */
  peerHandoff?: { canSubmit: boolean; onAsk: (draft: PeerQuestionDraft) => void } | null
  /**
   * Also renders the same conversation into `host` (for example on a page), sharing
   * every message, form and counter with the drawer.
   */
  inline?: InlineChatOptions | null
  /** Hides the "Ask CBIQ" trigger button. The drawer and the shared conversation stay mounted. */
  hideTrigger?: boolean
}

export interface InlineChatOptions {
  host: HTMLElement | null
  /** Rotating placeholder examples for the inline input. */
  examples: readonly string[]
  /** Starter chips shown under the inline input until the first question. */
  starters: readonly string[]
  /** Leading icons for the hero starter chips, matched to `starters` by position. */
  starterIcons?: readonly LucideIcon[]
  /** "hero" renders the inline chat as a full-width, centered chat. Omit for the original inline layout. */
  variant?: "hero"
}

const HERO_LINE = "See what other Global Mobility programs do. Every figure shows how many leaders are behind it."
const CBIQ_MARK_SRC = "/cbiq-mark.png"

// Hero surfaces are tints of the existing navy-1 token, so no new colors are introduced.
// Input (12% lift) sits above the chips (8%), which sit above cards (navy-2) and the page (navy).
const HERO_INPUT_SURFACE = "bg-[color-mix(in_srgb,var(--brand-navy-1)_88%,white)]"
const HERO_CHIP_SURFACE =
  "bg-[color-mix(in_srgb,var(--brand-navy-1)_92%,white)] hover:bg-[color-mix(in_srgb,var(--brand-navy-1)_89%,white)]"
const HERO_FOLLOW_UP_PLACEHOLDER = "Ask a follow-up"
const HERO_ROTATE_MS = 4000


const PEER_BLOCKED_LINE = "You already have a live question in the Community. You can ask another when it closes."
const PARTNER_DISCLAIMER = "The list covers providers who are CBIQ members. It is a list, not a recommendation."
const PARTNER_CONSENT = "I agree to CBIQ emailing me this list. My details are not shared with any provider."
const PARTNER_MESSAGES = {
  success:
    "Thank you. We will email you the list within two working days. If we do not have member providers in this area yet, we will let you know.",
  already: "You have already requested this list. We will email it to you shortly.",
  daily_limit: "You have reached the limit for today. Please try again tomorrow.",
  error: "Something went wrong. Please try again or email crossborderiq@gemevents.co.",
} as const

type PartnerForm = {
  messageId: string
  area: PartnerServiceArea
  note: string
  agreed: boolean
  sending: boolean
}

const TEAM_MESSAGES = {
  success: "Thanks. The team will reply by email to discuss what you need.",
  already: "You have already sent this request. The team will be in touch by email.",
  daily_limit: "You have reached today's limit for requests. Please try again tomorrow.",
  topic: "Please tell us in a few words what you need help with.",
  error: "Sorry, this is not available right now.",
} as const

type TeamForm = {
  messageId: string
  topic: string
  note: string
  sending: boolean
  error: string | null
}

const CANT_HELP_PATTERN =
  /outside the dataset|outside the benchmark|not part of this dashboard|sample is too small|not collected|request it as a custom analysis/i
const CUSTOM_REQUEST_SLA_LINE = "Our team will review and come back to you within two working days."
const CUSTOM_REQUEST_SENT_LINE = "Request sent. Our team will come back to you within two working days."
const MAX_CUSTOM_REQUEST_CHARS = 2000
const MAX_CUSTOM_CONTEXT_CHARS = 4000

type CustomRequestDraft = { text: string; context: string | null }
type CustomRequestStatus = "idle" | "sending" | "sent" | "error"

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
  status: "streaming" | "done" | "error"
  retryable?: boolean
  signals?: AskSignals
}

type HistoryTurn = { role: "user" | "assistant"; content: string }

function newId() {
  return Math.random().toString(36).slice(2)
}

function buildHistory(messages: ChatMessage[]): HistoryTurn[] {
  const turns: HistoryTurn[] = []
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]
    const reply = messages[i + 1]
    if (msg.role === "user" && reply?.role === "assistant" && reply.status === "done" && reply.content.trim()) {
      turns.push({ role: "user", content: msg.content }, { role: "assistant", content: reply.content })
      i++
    }
  }
  return turns.slice(-MAX_HISTORY_TURNS)
}

const markdownComponents: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 last:mb-0 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-slate-100">{children}</strong>,
  h1: ({ children }) => <h3 className="mb-2 mt-1 text-base font-semibold text-slate-100">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 mt-1 text-base font-semibold text-slate-100">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-2 mt-1 text-sm font-semibold text-slate-100">{children}</h4>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded bg-slate-800/80 px-1 py-0.5 font-mono text-[0.85em] text-slate-200">{children}</code>
  ),
  table: ({ children }) => (
    <div className="mb-3 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-slate-700/60 px-2 py-1.5 font-semibold text-slate-200">{children}</th>,
  td: ({ children }) => <td className="border-b border-slate-800 px-2 py-1.5 tabular-nums">{children}</td>,
}

function BetaTag() {
  return (
    <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wider text-primary">
      Beta
    </span>
  )
}

const SOLID_BUTTON =
  "inline-flex items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-brand-navy-3 transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-not-allowed disabled:opacity-40"
const OUTLINE_BUTTON =
  "inline-flex items-center justify-center rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
const DRAWER_FIELD =
  "w-full rounded-lg border border-slate-700/60 bg-brand-navy-3/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary/50 focus:outline-none disabled:opacity-60"

function ReplyActions({
  idPrefix,
  messageId,
  signals,
  peerHandoff,
  onPeers,
  partnerForm,
  partnerOutcome,
  onOpenPartner,
  onChangePartner,
  onSubmitPartner,
  teamForm,
  teamOutcome,
  onOpenTeam,
  onChangeTeam,
  onSubmitTeam,
}: {
  idPrefix: string
  messageId: string
  signals: AskSignals
  peerHandoff: AskCbiqProps["peerHandoff"]
  onPeers: (draft: PeerQuestionDraft) => void
  partnerForm: PartnerForm | null
  partnerOutcome: string | null
  onOpenPartner: (messageId: string, area: PartnerServiceArea) => void
  onChangePartner: (form: PartnerForm | null) => void
  onSubmitPartner: () => void
  teamForm: TeamForm | null
  teamOutcome: string | null
  onOpenTeam: (messageId: string, topic: string) => void
  onChangeTeam: (form: TeamForm | null) => void
  onSubmitTeam: () => void
}) {
  const peer = peerHandoff ? signals.peerQuestion : undefined
  const partner = signals.partnerIntro
  const team = signals.teamHelp
  if (!peer && !partner && !team) return null
  const blockedId = `${idPrefix}-peer-blocked-${messageId}`
  const disclaimerId = `${idPrefix}-partner-note-${messageId}`
  const teamLineId = `${idPrefix}-team-line-${messageId}`
  const showButtons = !partnerForm && !partnerOutcome && !teamForm && !teamOutcome

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-slate-700/60 pt-4">
      {team && showButtons && (
        <p id={teamLineId} className="text-xs leading-relaxed text-slate-400 text-pretty">
          {TEAM_HELP_LINE}
        </p>
      )}
      {showButtons && (
        <div className="flex flex-wrap gap-2">
          {team && (
            <button
              type="button"
              onClick={() => onOpenTeam(messageId, team.topic)}
              aria-describedby={teamLineId}
              className={peer || partner ? OUTLINE_BUTTON : SOLID_BUTTON}
            >
              {TEAM_HELP_BUTTON_LABEL}
            </button>
          )}
          {partner && (
            <button
              type="button"
              onClick={() => onOpenPartner(messageId, partner.serviceArea)}
              aria-describedby={disclaimerId}
              className={peer ? OUTLINE_BUTTON : SOLID_BUTTON}
            >
              {providerListLabel(partner.serviceArea)}
            </button>
          )}
          {peer && (
            <button
              type="button"
              onClick={() => onPeers(peer)}
              disabled={!peerHandoff?.canSubmit}
              aria-describedby={peerHandoff?.canSubmit ? undefined : blockedId}
              className={SOLID_BUTTON}
            >
              Ask your peers this
            </button>
          )}
        </div>
      )}
      {peer && !peerHandoff?.canSubmit && showButtons && (
        <p id={blockedId} className="text-xs leading-relaxed text-slate-400 text-pretty">
          {PEER_BLOCKED_LINE}
        </p>
      )}
      {partner && showButtons && (
        <p id={disclaimerId} className="text-xs leading-relaxed text-slate-500 text-pretty">
          {PARTNER_DISCLAIMER}
        </p>
      )}

      {partnerOutcome && (
        <p role="status" className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-slate-200">
          {partnerOutcome}
        </p>
      )}

      {partnerForm && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            onSubmitPartner()
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${idPrefix}-partner-area-${messageId}`} className="text-xs font-medium text-slate-200">
              Service area
            </label>
            <select
              id={`${idPrefix}-partner-area-${messageId}`}
              value={partnerForm.area}
              disabled={partnerForm.sending}
              onChange={(e) => {
                if (isPartnerServiceArea(e.target.value)) onChangePartner({ ...partnerForm, area: e.target.value })
              }}
              className={DRAWER_FIELD}
            >
              {PARTNER_SERVICE_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`${idPrefix}-partner-note-${messageId}`} className="text-xs font-medium text-slate-200">
                Anything specific you are looking for?
              </label>
              <span className="text-xs tabular-nums text-slate-500">
                {partnerForm.note.length}/{PARTNER_NOTE_MAX}
              </span>
            </div>
            <textarea
              id={`${idPrefix}-partner-note-${messageId}`}
              value={partnerForm.note}
              maxLength={PARTNER_NOTE_MAX}
              rows={3}
              disabled={partnerForm.sending}
              onChange={(e) => onChangePartner({ ...partnerForm, note: e.target.value })}
              placeholder="Optional"
              className={`${DRAWER_FIELD} resize-none`}
            />
          </div>
          <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-300">
            <input
              type="checkbox"
              required
              checked={partnerForm.agreed}
              disabled={partnerForm.sending}
              onChange={(e) => onChangePartner({ ...partnerForm, agreed: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            />
            <span>{PARTNER_CONSENT}</span>
          </label>
          <div className="flex items-center gap-4">
            <button type="submit" disabled={!partnerForm.agreed || partnerForm.sending} className={SOLID_BUTTON}>
              {partnerForm.sending ? "Sending…" : "Send me the list"}
            </button>
            <button
              type="button"
              onClick={() => onChangePartner(null)}
              disabled={partnerForm.sending}
              className="text-sm text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {teamOutcome && (
        <p role="status" className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-slate-200">
          {teamOutcome}
        </p>
      )}

      {teamForm && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            onSubmitTeam()
          }}
        >
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`${idPrefix}-team-topic-${messageId}`} className="text-xs font-medium text-slate-200">
                What do you need help with?
              </label>
              <span className="text-xs tabular-nums text-slate-500">
                {teamForm.topic.length}/{TEAM_TOPIC_MAX}
              </span>
            </div>
            <input
              id={`${idPrefix}-team-topic-${messageId}`}
              type="text"
              value={teamForm.topic}
              maxLength={TEAM_TOPIC_MAX}
              required
              disabled={teamForm.sending}
              aria-invalid={teamForm.error ? true : undefined}
              aria-describedby={teamForm.error ? `${idPrefix}-team-error-${messageId}` : undefined}
              onChange={(e) => onChangeTeam({ ...teamForm, topic: e.target.value, error: null })}
              className={DRAWER_FIELD}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`${idPrefix}-team-note-${messageId}`} className="text-xs font-medium text-slate-200">
                Anything else we should know? (optional)
              </label>
              <span className="text-xs tabular-nums text-slate-500">
                {teamForm.note.length}/{TEAM_NOTE_MAX}
              </span>
            </div>
            <textarea
              id={`${idPrefix}-team-note-${messageId}`}
              value={teamForm.note}
              maxLength={TEAM_NOTE_MAX}
              rows={3}
              disabled={teamForm.sending}
              onChange={(e) => onChangeTeam({ ...teamForm, note: e.target.value })}
              className={`${DRAWER_FIELD} resize-none`}
            />
          </div>
          {teamForm.error && (
            <p id={`${idPrefix}-team-error-${messageId}`} role="alert" className="text-xs leading-relaxed text-red-300">
              {teamForm.error}
            </p>
          )}
          <div className="flex items-center gap-4">
            <button type="submit" disabled={!teamForm.topic.trim() || teamForm.sending} className={SOLID_BUTTON}>
              {teamForm.sending ? "Sending…" : "Send request"}
            </button>
            <button
              type="button"
              onClick={() => onChangeTeam(null)}
              disabled={teamForm.sending}
              className="text-sm text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export function AskCbiq({
  starterQuestions = VENDOR_STARTER_QUESTIONS,
  forbiddenMessage = MEMBERS_ONLY_MESSAGE,
  locked: lockedProp = false,
  limited = false,
  customAnalysis = false,
  initialQuestion,
  askRequest,
  peerHandoff = null,
  inline = null,
  hideTrigger = false,
}: AskCbiqProps = {}) {
  // A 403 means the account has no Ask CBIQ access at all; a 429 only means the allowance is used up.
  const [noAccess, setNoAccess] = useState(false)
  const locked = lockedProp || noAccess
  const [period, setPeriod] = useState<ChatPeriod | null>(null)
  const weekly = period ? period === "week" : limited
  const inlineHost = inline?.host ?? null
  const [inlineFocused, setInlineFocused] = useState(false)
  const inlineInputRef = useRef<HTMLTextAreaElement>(null)
  const [partnerForm, setPartnerForm] = useState<PartnerForm | null>(null)
  const [partnerOutcome, setPartnerOutcome] = useState<Record<string, string>>({})
  const [teamForm, setTeamForm] = useState<TeamForm | null>(null)
  const [teamOutcome, setTeamOutcome] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(Boolean(initialQuestion))
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState(locked ? "" : (initialQuestion ?? ""))
  const [streaming, setStreaming] = useState(false)
  const [remaining, setRemaining] = useState<number | null>(null)
  const [requestDraft, setRequestDraft] = useState<CustomRequestDraft | null>(null)
  const [requestStatus, setRequestStatus] = useState<CustomRequestStatus>("idle")
  const [requestError, setRequestError] = useState<string | null>(null)
  const drawerScrollRef = useRef<HTMLDivElement>(null)
  const inlineScrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const showCustomAnalysis = customAnalysis && !locked

  const openCustomRequest = (text: string, context: string | null) => {
    setRequestDraft({ text: text.slice(0, MAX_CUSTOM_REQUEST_CHARS), context })
    setRequestStatus("idle")
    setRequestError(null)
  }

  const openFromFooter = () => {
    const lastQuestion = [...messages].reverse().find((m) => m.role === "user")
    openCustomRequest(lastQuestion?.content ?? "", null)
  }

  const openFromAnswer = (assistantId: string) => {
    const index = messages.findIndex((m) => m.id === assistantId)
    const question = messages[index - 1]
    const answer = messages[index]
    if (index < 1 || question?.role !== "user" || !answer) return
    const context = `Question: ${question.content}\n\nAnswer: ${answer.content}`.slice(0, MAX_CUSTOM_CONTEXT_CHARS)
    openCustomRequest(question.content, context)
  }

  const submitCustomRequest = async () => {
    if (!requestDraft || !requestDraft.text.trim() || requestStatus === "sending") return
    setRequestStatus("sending")
    setRequestError(null)
    try {
      const res = await fetch("/api/custom-data-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_text: requestDraft.text.trim(),
          ...(requestDraft.context ? { chat_context: requestDraft.context } : {}),
        }),
      })
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !body?.ok) {
        setRequestError(body?.error ?? "Something went wrong sending your request. Please try again.")
        setRequestStatus("error")
        return
      }
      setRequestStatus("sent")
    } catch {
      setRequestError(NETWORK_ERROR_MESSAGE)
      setRequestStatus("error")
    }
  }

  const openPartnerForm = (messageId: string, area: PartnerServiceArea) => {
    setPartnerForm({ messageId, area, note: "", agreed: false, sending: false })
  }

  const submitPartnerForm = async () => {
    if (!partnerForm || !partnerForm.agreed || partnerForm.sending) return
    const index = messages.findIndex((m) => m.id === partnerForm.messageId)
    const question = index > 0 && messages[index - 1]?.role === "user" ? messages[index - 1].content : ""
    setPartnerForm({ ...partnerForm, sending: true })
    let outcome: string = PARTNER_MESSAGES.error
    try {
      const res = await fetch("/api/partner-intro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceArea: partnerForm.area, note: partnerForm.note.trim(), question }),
      })
      const body = (await res.json().catch(() => null)) as
        | { ok: true; already_requested?: boolean }
        | { ok: false; error?: string }
        | null
      if (body?.ok) outcome = body.already_requested ? PARTNER_MESSAGES.already : PARTNER_MESSAGES.success
      else if (body?.error === "daily_limit") outcome = PARTNER_MESSAGES.daily_limit
    } catch {
      outcome = PARTNER_MESSAGES.error
    }
    setPartnerOutcome((prev) => ({ ...prev, [partnerForm.messageId]: outcome }))
    setPartnerForm(null)
  }

  const openTeamForm = (messageId: string, topic: string) => {
    setTeamForm({ messageId, topic: topic.slice(0, TEAM_TOPIC_MAX), note: "", sending: false, error: null })
  }

  const submitTeamForm = async () => {
    if (!teamForm || teamForm.sending) return
    const topic = teamForm.topic.trim()
    if (!topic) {
      setTeamForm({ ...teamForm, error: TEAM_MESSAGES.topic })
      return
    }
    const index = messages.findIndex((m) => m.id === teamForm.messageId)
    const question = index > 0 && messages[index - 1]?.role === "user" ? messages[index - 1].content : ""
    setTeamForm({ ...teamForm, sending: true, error: null })
    let outcome: string = TEAM_MESSAGES.error
    try {
      const res = await fetch("/api/team-help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, note: teamForm.note.trim(), question }),
      })
      const body = (await res.json().catch(() => null)) as
        | { ok: true; already_requested?: boolean }
        | { ok: false; error?: string }
        | null
      if (body?.ok) outcome = body.already_requested ? TEAM_MESSAGES.already : TEAM_MESSAGES.success
      else if (body?.error === "daily_limit") outcome = TEAM_MESSAGES.daily_limit
      else if (body?.error === "topic") {
        setTeamForm({ ...teamForm, sending: false, error: TEAM_MESSAGES.topic })
        return
      }
    } catch {
      outcome = TEAM_MESSAGES.error
    }
    setTeamOutcome((prev) => ({ ...prev, [teamForm.messageId]: outcome }))
    setTeamForm(null)
  }

  const handOffToPeers = (draft: PeerQuestionDraft) => {
    if (!peerHandoff?.canSubmit) return
    setOpen(false)
    peerHandoff.onAsk(draft)
  }

  // Scrolls each thread inside its own box, so the page around an inline chat never moves.
  useEffect(() => {
    for (const el of [drawerScrollRef.current, inlineScrollRef.current]) {
      if (el) el.scrollTop = el.scrollHeight
    }
  }, [messages, open, inlineHost])

  useEffect(() => () => abortRef.current?.abort(), [])

  const updateMessage = useCallback((id: string, patch: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) } : m)),
    )
  }, [])

  const send = useCallback(
    async (rawQuestion: string, priorMessages: ChatMessage[]) => {
      const question = rawQuestion.trim()
      if (locked || !question || streaming) return

      const userMsg: ChatMessage = { id: newId(), role: "user", content: question, status: "done" }
      const assistantMsg: ChatMessage = { id: newId(), role: "assistant", content: "", status: "streaming" }
      const history = buildHistory(priorMessages)
      setMessages([...priorMessages, userMsg, assistantMsg])
      setInput("")
      setStreaming(true)

      const controller = new AbortController()
      abortRef.current = controller

      try {
        const res = await fetch("/api/ask-cbiq", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, history }),
          signal: controller.signal,
        })

        const remainingHeader = res.headers.get("X-Chat-Remaining")
        if (remainingHeader !== null && Number.isFinite(Number(remainingHeader))) {
          setRemaining(Number(remainingHeader))
        }
        const periodHeader = res.headers.get("X-Chat-Period")
        const responsePeriod: ChatPeriod | null =
          periodHeader === "week" || periodHeader === "day" ? periodHeader : null
        if (responsePeriod) setPeriod(responsePeriod)

        // Out of weekly questions: the question goes back into the input and the panel replaces it.
        if (res.status === 429 && (responsePeriod ? responsePeriod === "week" : limited)) {
          setRemaining(0)
          setMessages(priorMessages)
          setInput(question)
          return
        }

        if (!res.ok) {
          let message = "Something went wrong. Please try again."
          const body = (await res.json().catch(() => null)) as { error?: string } | null
          if (body?.error) message = body.error
          if (res.status === 403) setNoAccess(true)
          if ((res.status === 401 || res.status === 403) && forbiddenMessage) message = forbiddenMessage
          updateMessage(assistantMsg.id, { content: message, status: "error", retryable: res.status >= 500 })
          return
        }

        if (!res.body) throw new Error("Empty response")
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let raw = ""
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = decoder.decode(value, { stream: true })
          if (!chunk) continue
          raw += chunk
          updateMessage(assistantMsg.id, { content: raw.split(SIGNALS_SEPARATOR)[0] })
        }
        const separatorAt = raw.indexOf(SIGNALS_SEPARATOR)
        let signals: AskSignals | undefined
        if (separatorAt >= 0) {
          try {
            signals = validateSignals(JSON.parse(raw.slice(separatorAt + 1))) ?? undefined
          } catch {
            signals = undefined
          }
        }
        updateMessage(assistantMsg.id, { status: "done", signals })
      } catch (err) {
        if (controller.signal.aborted) return
        updateMessage(assistantMsg.id, { content: NETWORK_ERROR_MESSAGE, status: "error", retryable: true })
      } finally {
        if (abortRef.current === controller) abortRef.current = null
        setStreaming(false)
      }
    },
    [locked, limited, streaming, forbiddenMessage, updateMessage],
  )

  // Latest values for the external-request effect, so it runs once per request id.
  const latestRef = useRef({ send, messages, locked, streaming, remaining, inlineHost })
  useEffect(() => {
    latestRef.current = { send, messages, locked, streaming, remaining, inlineHost }
  })
  const askRequestId = askRequest?.id
  const askRequestQuestion = askRequest?.question
  useEffect(() => {
    if (askRequestId == null || !askRequestQuestion) return
    const latest = latestRef.current
    // With an inline chat on the page the answer appears there, so the drawer stays closed.
    if (!latest.inlineHost) setOpen(true)
    if (latest.locked) return
    const question = askRequestQuestion.trim().slice(0, 1000)
    // Out of daily allowance or mid-answer: leave the question typed in, never bypass the limit.
    if (latest.streaming || latest.remaining === 0) {
      setInput(question)
      return
    }
    void latest.send(question, latest.messages)
  }, [askRequestId, askRequestQuestion])

  const retry = (assistantId: string) => {
    const index = messages.findIndex((m) => m.id === assistantId)
    const question = messages[index - 1]
    if (index < 1 || question?.role !== "user") return
    void send(question.content, messages.slice(0, index - 1))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey) return
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    e.preventDefault()
    void send(input, messages)
  }

  const canSend = !locked && input.trim().length > 0 && !streaming && remaining !== 0
  const hasMessages = messages.length > 0
  const usedUp = !locked && weekly && remaining === 0
  const inlineExample = useRotatingExample(
    inline?.examples,
    Boolean(inlineHost) && !inlineFocused && input === "" && !streaming && !locked && !usedUp,
    inline?.variant === "hero" ? HERO_ROTATE_MS : undefined,
  )

  const renderAssistantBody = (m: ChatMessage, idPrefix: string) => (
    <>
              {m.status === "streaming" && !m.content ? (
                <span role="status" className="inline-flex items-center gap-2 py-0.5 text-slate-400">
                  <span className="inline-flex gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary/70" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary/70 [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary/70 [animation-delay:300ms]" />
                  </span>
                  Checking the benchmark...
                </span>
              ) : m.status === "error" ? (
                <div className="flex flex-col items-start gap-2">
                  <p>{m.content}</p>
                  {m.retryable && (
                    <button
                      type="button"
                      onClick={() => retry(m.id)}
                      disabled={streaming}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </button>
                  )}
                </div>
              ) : (
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                  {m.content}
                </ReactMarkdown>
              )}
              {m.status === "done" && !locked && m.signals && (
                <ReplyActions
                  idPrefix={idPrefix}
                  messageId={m.id}
                  signals={m.signals}
                  peerHandoff={peerHandoff}
                  onPeers={handOffToPeers}
                  partnerForm={partnerForm?.messageId === m.id ? partnerForm : null}
                  partnerOutcome={partnerOutcome[m.id] ?? null}
                  onOpenPartner={openPartnerForm}
                  onChangePartner={setPartnerForm}
                  onSubmitPartner={() => void submitPartnerForm()}
                  teamForm={teamForm?.messageId === m.id ? teamForm : null}
                  teamOutcome={teamOutcome[m.id] ?? null}
                  onOpenTeam={openTeamForm}
                  onChangeTeam={setTeamForm}
                  onSubmitTeam={() => void submitTeamForm()}
                />
              )}
              {showCustomAnalysis && m.status === "done" && !m.signals?.partnerIntro && CANT_HELP_PATTERN.test(m.content) && (
                <button
                  type="button"
                  onClick={() => openFromAnswer(m.id)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:border-primary/60 hover:bg-primary/20"
                >
                  <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                  Request this as a custom analysis
                </button>
              )}
    </>
  )

  const renderMessages = (idPrefix: string) => (
    <ul className="flex flex-col gap-4">
      {messages.map((m) =>
        m.role === "user" ? (
          <li key={m.id} className="flex justify-end">
            <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary/15 px-4 py-2.5 text-sm text-slate-100">
              {m.content}
            </div>
          </li>
        ) : (
          <li key={m.id} className="flex justify-start">
            <div
              className={`max-w-[92%] rounded-2xl rounded-bl-sm border px-4 py-3 text-sm ${
                m.status === "error"
                  ? "border-red-500/30 bg-red-500/10 text-red-200"
                  : "border-slate-700/60 bg-brand-navy-3/60 text-slate-300"
              }`}
            >
              {renderAssistantBody(m, idPrefix)}
            </div>
          </li>
        ),
      )}
    </ul>
  )

  const renderHeroMessages = (idPrefix: string) => (
    <ul className="flex flex-col gap-6">
      {messages.map((m) =>
        m.role === "user" ? (
          <li key={m.id} className="flex justify-end">
            <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-md border border-slate-700/50 bg-brand-navy-2 px-5 py-3 text-[15px] leading-7 text-slate-100 shadow-[0_4px_16px_rgb(0_0_0/0.25)]">
              {m.content}
            </div>
          </li>
        ) : (
          <li key={m.id} className="flex items-start gap-3">
            <img
              src={CBIQ_MARK_SRC}
              alt=""
              aria-hidden="true"
              width={24}
              height={24}
              className="mt-2 h-6 w-6 shrink-0"
            />
            <span className="sr-only">CBIQ:</span>
            <div
              className={`min-w-0 flex-1 rounded-2xl rounded-tl-md border px-5 py-4 text-[15px] leading-7 ${
                m.status === "error"
                  ? "border-red-500/30 bg-red-500/10 text-red-200"
                  : "border-slate-700/60 bg-brand-navy-1 text-slate-200 shadow-[0_8px_24px_rgb(0_0_0/0.3)]"
              }`}
            >
              {renderAssistantBody(m, idPrefix)}
            </div>
          </li>
        ),
      )}
    </ul>
  )

  const renderLocked = (className: string) => (
    <div className={className}>
      <div className="flex items-center gap-2 rounded-xl border border-slate-700/60 bg-brand-navy-3/60 px-4 py-3 text-sm text-slate-400">
        <Lock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {LOCKED_INPUT_LINE}
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-slate-400 text-pretty">{UNLOCK_LINE}</p>
        <Link
          href={UNLOCK_HREF}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90"
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          Unlock full access
        </Link>
      </div>
    </div>
  )

  const renderUsedUp = (className: string) => (
    <div className={className}>
      <div
        role="status"
        className="flex flex-col items-start gap-3 rounded-xl border border-primary/30 bg-brand-navy-3/60 px-4 py-4"
      >
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-slate-100 text-balance">{USED_UP_HEADING}</h3>
          <p className="text-sm leading-relaxed text-slate-400 text-pretty">{USED_UP_LINE}</p>
        </div>
        <Link
          href={SURVEY_HREF}
          className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Take the survey
        </Link>
      </div>
    </div>
  )

  const renderAllowanceIntro = (className = "mt-2 text-xs leading-relaxed text-slate-400 text-pretty") =>
    weekly && !hasMessages && remaining === null ? (
      <p className={className}>
        You have 3 questions this week.{" "}
        <Link href={SURVEY_HREF} className="text-primary underline underline-offset-2 hover:text-primary/90">
          Complete the 2027 survey
        </Link>{" "}
        for 30 days of full access.
      </p>
    ) : null

  const renderCustomRequest = (idPrefix: string, className: string) =>
    showCustomAnalysis && requestDraft ? (
      <div className={className}>
        {requestStatus === "sent" ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3">
            <p className="text-sm text-slate-200" role="status">
              {CUSTOM_REQUEST_SENT_LINE}
            </p>
            <button
              type="button"
              onClick={() => setRequestDraft(null)}
              aria-label="Close"
              className="shrink-0 text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <form
            className="rounded-xl border border-primary/30 bg-brand-navy-3/60 p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submitCustomRequest()
            }}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor={`${idPrefix}-custom-request`} className="text-sm font-medium text-slate-100">
                Request custom analysis
              </label>
              <button
                type="button"
                onClick={() => setRequestDraft(null)}
                aria-label="Cancel custom analysis request"
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <textarea
              id={`${idPrefix}-custom-request`}
              value={requestDraft.text}
              onChange={(e) => setRequestDraft({ ...requestDraft, text: e.target.value })}
              rows={3}
              maxLength={MAX_CUSTOM_REQUEST_CHARS}
              disabled={requestStatus === "sending"}
              placeholder="Describe the analysis you need…"
              className="w-full resize-none rounded-lg border border-slate-700/60 bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary/50 focus:outline-none disabled:opacity-60"
            />
            {requestError && (
              <p className="mt-2 text-xs text-red-300" role="alert">
                {requestError}
              </p>
            )}
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-slate-400 text-pretty">{CUSTOM_REQUEST_SLA_LINE}</p>
              <button
                type="submit"
                disabled={!requestDraft.text.trim() || requestStatus === "sending"}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-brand-navy-3 transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {requestStatus === "sending" ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        )}
      </div>
    ) : null

  const renderFooter = () =>
    showCustomAnalysis || remaining !== null ? (
      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-500">
        {showCustomAnalysis ? (
          <button
            type="button"
            onClick={openFromFooter}
            className="text-left text-slate-400 transition-colors hover:text-primary"
          >
            Need something deeper? <span className="underline underline-offset-2">Request custom analysis.</span>
          </button>
        ) : (
          <span />
        )}
        {remaining !== null && (
          <span className="shrink-0">
            {remaining} {remaining === 1 ? "question" : "questions"} left {weekly ? "this week" : "today"}
          </span>
        )}
      </div>
    ) : null

  const inlineBody = inline ? (
    <div className={`flex min-h-0 flex-1 flex-col gap-3 ${hasMessages ? "" : "overflow-y-auto"}`}>
      {hasMessages && (
        <div
          ref={inlineScrollRef}
          aria-live="polite"
          className="max-h-[60vh] min-h-0 overflow-y-auto overscroll-contain pr-1 lg:max-h-none lg:flex-1"
        >
          {renderMessages("ask-cbiq-inline")}
        </div>
      )}
      {renderCustomRequest("ask-cbiq-inline", "")}
      {locked ? (
        renderLocked("")
      ) : usedUp ? (
        renderUsedUp("")
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!input.trim()) {
              inlineInputRef.current?.focus()
              return
            }
            void send(input, messages)
          }}
        >
          <div className="relative">
            <label htmlFor="ask-cbiq-inline-input" className="sr-only">
              {INLINE_INPUT_LABEL}
            </label>
            <textarea
              id="ask-cbiq-inline-input"
              ref={inlineInputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              onFocus={() => setInlineFocused(true)}
              onBlur={() => setInlineFocused(false)}
              rows={hasMessages ? 2 : 3}
              maxLength={1000}
              disabled={streaming}
              placeholder={streaming ? "Answering…" : inlineFocused || !inlineExample.text ? INLINE_INPUT_LABEL : ""}
              className="block w-full resize-none rounded-lg bg-slate-100 py-3 pl-4 pr-24 text-sm leading-6 text-brand-navy placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-1 disabled:opacity-70"
            />
            {!inlineFocused && input === "" && !streaming && inlineExample.text && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute left-4 right-24 top-3 truncate text-sm leading-6 text-slate-500 transition-opacity duration-300 motion-reduce:transition-none ${
                  inlineExample.visible ? "opacity-100" : "opacity-0"
                }`}
              >
                {inlineExample.text}
              </span>
            )}
            <button
              type="submit"
              disabled={streaming || remaining === 0}
              className="absolute bottom-2 right-2 h-10 rounded-md bg-brand-teal px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy disabled:cursor-not-allowed disabled:opacity-50"
            >
              Ask
            </button>
          </div>
          {renderFooter()}
          {renderAllowanceIntro()}
        </form>
      )}
      {!hasMessages && !locked && !usedUp && inline.starters.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Try asking</p>
          <div className="flex flex-wrap gap-2">
            {inline.starters.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void send(q, messages)}
                disabled={streaming || remaining === 0}
                className="rounded-full border border-primary/30 bg-brand-navy-3/60 px-3 py-1.5 text-left text-sm text-slate-200 transition-colors hover:border-primary/60 hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  ) : null

  const heroPlaceholder = streaming
    ? "Answering…"
    : hasMessages
      ? HERO_FOLLOW_UP_PLACEHOLDER
      : inlineFocused || !inlineExample.text
        ? INLINE_INPUT_LABEL
        : ""
  const showHeroExample = !hasMessages && !inlineFocused && input === "" && !streaming && Boolean(inlineExample.text)

  const heroBody = inline ? (
    <div className="flex flex-col gap-6">
      {!hasMessages ? (
        <div className="mx-auto flex max-w-[720px] flex-col items-center gap-4 text-center">
          <img
            src={CBIQ_MARK_SRC}
            alt=""
            aria-hidden="true"
            width={48}
            height={48}
            className={`h-12 w-12 ${streaming ? "animate-pulse motion-reduce:animate-none" : ""}`}
          />
          <h2 className="text-balance text-4xl font-bold leading-tight tracking-tight text-slate-100 sm:text-5xl">
            Ask <span className="text-brand-teal">CBIQ</span>
          </h2>
          <p className="max-w-[560px] text-pretty text-base leading-relaxed text-slate-300">{HERO_LINE}</p>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[720px] items-center gap-2">
          <img
            src={CBIQ_MARK_SRC}
            alt=""
            aria-hidden="true"
            width={24}
            height={24}
            className={`h-6 w-6 ${streaming ? "animate-pulse motion-reduce:animate-none" : ""}`}
          />
          <h2 className="text-lg font-semibold leading-snug text-slate-100">
            Ask <span className="text-brand-teal">CBIQ</span>
          </h2>
        </div>
      )}

      {hasMessages && (
        <div
          ref={inlineScrollRef}
          aria-live="polite"
          className="max-h-[calc(70vh-10rem)] min-h-0 overflow-y-auto overscroll-contain"
        >
          <div className="mx-auto w-full max-w-[720px] pr-1">{renderHeroMessages("ask-cbiq-hero")}</div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-2">
        {locked ? (
          renderLocked("")
        ) : usedUp ? (
          renderUsedUp("")
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!input.trim()) {
                inlineInputRef.current?.focus()
                return
              }
              void send(input, messages)
            }}
          >
            <div
              className={`flex min-h-16 items-end gap-2 rounded-[32px] border-[1.5px] border-brand-teal/70 py-2.5 pl-6 pr-3 shadow-[0_10px_30px_rgb(0_0_0/0.35)] transition-[border-color,box-shadow] duration-200 focus-within:border-brand-teal focus-within:shadow-[0_0_0_4px_rgb(var(--brand-teal-rgb)/0.2),0_0_28px_rgb(var(--brand-teal-rgb)/0.3),0_10px_30px_rgb(0_0_0/0.35)] motion-reduce:transition-none ${HERO_INPUT_SURFACE}`}
            >
              <label htmlFor="ask-cbiq-hero-input" className="sr-only">
                {INLINE_INPUT_LABEL}
              </label>
              <div className="relative min-w-0 flex-1">
                <textarea
                  id="ask-cbiq-hero-input"
                  ref={inlineInputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                  onFocus={() => setInlineFocused(true)}
                  onBlur={() => setInlineFocused(false)}
                  rows={1}
                  maxLength={1000}
                  disabled={streaming}
                  placeholder={heroPlaceholder}
                  className="block max-h-40 min-h-10 w-full resize-none bg-transparent py-2 text-base leading-6 text-slate-100 [field-sizing:content] placeholder:text-slate-300 focus:outline-none disabled:opacity-70"
                />
                {showHeroExample && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-2 truncate text-base leading-6 text-slate-300 transition-opacity duration-300 motion-reduce:transition-none ${
                      inlineExample.visible ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    {inlineExample.text}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={streaming || remaining === 0}
                aria-label="Send question"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-brand-navy transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-1 disabled:cursor-not-allowed disabled:opacity-50 bg-brand-teal ${
                  input.trim() ? "hover:bg-brand-teal/90" : "opacity-60"
                }`}
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {!locked && !usedUp && remaining !== null && (
          <p className="px-5 text-xs leading-5 text-slate-300">
            {remaining} {remaining === 1 ? "question" : "questions"} left {weekly ? "this week" : "today"}
          </p>
        )}
        {!locked && !usedUp && renderAllowanceIntro("px-5 text-sm leading-6 text-slate-300 text-pretty")}
      </div>

      {!hasMessages && !locked && !usedUp && inline.starters.length > 0 && (
        <ul aria-label="Suggested questions" className="mx-auto flex w-full max-w-[960px] flex-col gap-3 lg:grid lg:grid-cols-3">
          {inline.starters.map((q, i) => {
            const Icon = inline.starterIcons?.[i]
            return (
              <li key={q} className="flex">
                <button
                  type="button"
                  onClick={() => void send(q, messages)}
                  disabled={streaming || remaining === 0}
                  className={`flex min-h-[76px] w-full items-center gap-3 rounded-2xl border border-brand-teal/30 px-4 py-3 text-left text-sm font-medium leading-5 text-slate-50 shadow-[0_4px_12px_rgb(0_0_0/0.2)] transition-[border-color,background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-brand-teal hover:shadow-[0_10px_24px_rgb(0_0_0/0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${HERO_CHIP_SURFACE}`}
                >
                  {Icon && (
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-teal/15"
                    >
                      <Icon className="h-4 w-4 text-brand-teal" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 text-pretty">{q}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {showCustomAnalysis && (
        <div className="mx-auto flex w-full max-w-[720px] flex-col items-center gap-3">
          {!requestDraft && (
            <button
              type="button"
              onClick={openFromFooter}
              className="rounded-sm text-center text-sm text-slate-300 transition-colors hover:text-brand-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/70"
            >
              Need something deeper?{" "}
              <span className="text-brand-teal underline underline-offset-2">Request custom analysis.</span>
            </button>
          )}
          {renderCustomRequest("ask-cbiq-hero", "w-full")}
        </div>
      )}
    </div>
  ) : null

  const portalBody = inline?.variant === "hero" ? heroBody : inlineBody

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/20 focus:outline-none focus-visible:ring-1 focus-visible:ring-primary/60"
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          Ask CBIQ
          <BetaTag />
        </button>
      )}

      {inlineHost && portalBody ? createPortal(portalBody, inlineHost) : null}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full gap-0 border-primary/20 bg-gradient-to-b from-brand-navy-2 to-brand-navy-3 p-0 text-slate-300 sm:max-w-lg"
        >
          <SheetHeader className="border-b border-slate-700/60 p-5 pr-12">
            <SheetTitle className="flex items-center gap-2 text-lg font-semibold text-slate-100">
              Ask CBIQ
              <BetaTag />
            </SheetTitle>
            <SheetDescription className="text-sm text-slate-400">
              Answers are computed from the live benchmark. Every figure states its base.
            </SheetDescription>
          </SheetHeader>

          <div ref={drawerScrollRef} className="flex-1 overflow-y-auto px-5 py-5" aria-live="polite">
            {hasMessages ? (
              renderMessages("ask-cbiq")
            ) : (
              <div className="flex h-full flex-col justify-end gap-3">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Try asking</p>
                <div className="flex flex-col items-start gap-2">
                  {starterQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void send(q, messages)}
                      disabled={locked || streaming || remaining === 0}
                      className="rounded-full border border-primary/30 bg-brand-navy-3/60 px-3 py-1.5 text-left text-sm text-slate-200 transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {locked ? (
            renderLocked("border-t border-slate-700/60 p-4")
          ) : usedUp ? (
            renderUsedUp("border-t border-slate-700/60 p-4")
          ) : (
            <>
              {renderCustomRequest("ask-cbiq", "border-t border-slate-700/60 px-4 pt-4")}
              <form
                className="border-t border-slate-700/60 p-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  void send(input, messages)
                }}
              >
                <div className="flex items-end gap-2 rounded-xl border border-slate-700/60 bg-brand-navy-3/60 p-2 focus-within:border-primary/50">
                  <label htmlFor="ask-cbiq-input" className="sr-only">
                    Ask a question about the benchmark
                  </label>
                  <textarea
                    id="ask-cbiq-input"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={onKeyDown}
                    rows={2}
                    maxLength={1000}
                    disabled={streaming}
                    placeholder={streaming ? "Answering…" : "Ask about the benchmark…"}
                    className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Send question"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-brand-navy-3 transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {renderFooter()}
                {renderAllowanceIntro()}
              </form>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
