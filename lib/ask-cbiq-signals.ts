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

/** Plural provider phrase per service area, used in the button label and the answer sentence. */
export const PROVIDER_PHRASES: Record<PartnerServiceArea, string> = {
  Immigration: "immigration providers",
  Tax: "tax providers",
  Payroll: "payroll providers",
  "Relocation management": "relocation providers",
  "Destination services": "destination services providers",
  "Household goods moving": "moving companies",
  "Temporary accommodation": "temporary accommodation providers",
  "Assignment management technology": "mobility technology providers",
  "Compensation and cost-of-living data": "compensation data providers",
  "Cultural and language training": "training providers",
  "Partner support": "partner support providers",
  "Remote work compliance": "remote work compliance providers",
  Other: "providers",
}

export const providerListLabel = (area: PartnerServiceArea) => `Request a list of ${PROVIDER_PHRASES[area]}`

export const providerListSentence = (area: PartnerServiceArea) =>
  `CBIQ can also send you a list of ${PROVIDER_PHRASES[area]} in our network if that would help.`

export const PEER_QUESTION_MIN = 10
export const PEER_QUESTION_MAX = 300
export const PEER_OPTION_MAX = 60
export const PEER_OPTIONS_MIN = 2
export const PEER_OPTIONS_MAX = 5
export const PARTNER_NOTE_MAX = 500
export const TEAM_TOPIC_MIN = 2
export const TEAM_TOPIC_MAX = 120
export const TEAM_NOTE_MAX = 1000

export const TEAM_HELP_BUTTON_LABEL = "Talk to the team"
export const TEAM_HELP_LINE =
  "Need help building a policy or working through a challenge? Our team has advised some of the world's largest employers."

/** Separates the visible answer from the validated signals JSON at the end of the response stream. */
export const SIGNALS_SEPARATOR = "\u001E"

export interface PeerQuestionDraft {
  question: string
  options: string[]
}

export interface AskSignals {
  peerQuestion?: PeerQuestionDraft
  partnerIntro?: { serviceArea: PartnerServiceArea }
  teamHelp?: { topic: string }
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

/** A cleaned team help topic within the length limits, or null. */
export function validTeamTopic(value: unknown): string | null {
  const topic = cleanText(value)
  return topic && topic.length >= TEAM_TOPIC_MIN && topic.length <= TEAM_TOPIC_MAX ? topic : null
}

/** Drops anything that fails the limits; returns null when nothing valid remains. */
export function validateSignals(raw: unknown): AskSignals | null {
  if (!raw || typeof raw !== "object") return null
  const { peerQuestion, partnerIntro, teamHelp } = raw as {
    peerQuestion?: unknown
    partnerIntro?: unknown
    teamHelp?: unknown
  }
  const signals: AskSignals = {}
  const peer = validPeerQuestion(peerQuestion)
  if (peer) signals.peerQuestion = peer
  const area =
    partnerIntro && typeof partnerIntro === "object" ? (partnerIntro as { serviceArea?: unknown }).serviceArea : null
  if (isPartnerServiceArea(area)) signals.partnerIntro = { serviceArea: area }
  const topic = validTeamTopic(teamHelp && typeof teamHelp === "object" ? (teamHelp as { topic?: unknown }).topic : null)
  if (topic) signals.teamHelp = { topic }
  return signals.peerQuestion || signals.partnerIntro || signals.teamHelp ? signals : null
}
