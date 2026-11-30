// Shared by the Ask CBIQ route, the Ask CBIQ drawer and /api/partner-intro. Client safe.

export const PARTNER_SERVICE_AREAS = [
  "Immigration",
  "Tax",
  "Payroll",
  "Relocation management",
  "Destination services",
  "Household goods moving",
  "Temporary accommodation",
  "Assignment management technology",
  "Compensation and cost-of-living data",
  "Cultural and language training",
  "Partner support",
  "Remote work compliance",
  "Other",
] as const

export type PartnerServiceArea = (typeof PARTNER_SERVICE_AREAS)[number]

export const PEER_QUESTION_MIN = 10
export const PEER_QUESTION_MAX = 300
export const PEER_OPTION_MAX = 60
export const PEER_OPTIONS_MIN = 2
export const PEER_OPTIONS_MAX = 5
export const PARTNER_NOTE_MAX = 500

/** The model writes this, then one JSON object, as its final line. The server strips it. */
export const SIGNALS_MARKER = "<<CBIQ_SIGNALS>>"

/** Separates the visible answer from the validated signals JSON at the end of the response stream. */
export const SIGNALS_SEPARATOR = "\u001E"

export interface PeerQuestionDraft {
  question: string
  options: string[]
}

export interface AskSignals {
  peerQuestion?: PeerQuestionDraft
  partnerIntro?: { serviceArea: PartnerServiceArea }
}

export function isPartnerServiceArea(value: unknown): value is PartnerServiceArea {
  return typeof value === "string" && (PARTNER_SERVICE_AREAS as readonly string[]).includes(value)
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const text = value.replace(/\s+/g, " ").trim()
  return text.length > 0 ? text : null
}

function validPeerQuestion(raw: unknown): PeerQuestionDraft | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const { question, options } = raw as { question?: unknown; options?: unknown }
  const q = cleanText(question)
  if (!q || q.length < PEER_QUESTION_MIN || q.length > PEER_QUESTION_MAX) return undefined
  if (!Array.isArray(options)) return undefined
  const opts = options.map(cleanText)
  if (opts.length < PEER_OPTIONS_MIN || opts.length > PEER_OPTIONS_MAX) return undefined
  if (opts.some((o) => !o || o.length > PEER_OPTION_MAX)) return undefined
  const list = opts as string[]
  if (new Set(list.map((o) => o.toLowerCase())).size !== list.length) return undefined
  return { question: q, options: list }
}

/** Drops anything that fails the limits; returns null when nothing valid remains. */
export function validateSignals(raw: unknown): AskSignals | null {
  if (!raw || typeof raw !== "object") return null
  const { peerQuestion, partnerIntro } = raw as { peerQuestion?: unknown; partnerIntro?: unknown }
  const signals: AskSignals = {}
  const peer = validPeerQuestion(peerQuestion)
  if (peer) signals.peerQuestion = peer
  const area =
    partnerIntro && typeof partnerIntro === "object" ? (partnerIntro as { serviceArea?: unknown }).serviceArea : null
  if (isPartnerServiceArea(area)) signals.partnerIntro = { serviceArea: area }
  return signals.peerQuestion || signals.partnerIntro ? signals : null
}

/** Length of the longest suffix of text that is a prefix of marker, so a split marker is never streamed. */
export function partialMarkerLength(text: string, marker: string): number {
  for (let n = Math.min(marker.length - 1, text.length); n > 0; n--) {
    if (text.endsWith(marker.slice(0, n))) return n
  }
  return 0
}
