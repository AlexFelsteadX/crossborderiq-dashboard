// Shared shape and wording for the structured "What to do next" brief.
// The route validates against these rules and the panel and PDF render from them,
// so the brief format cannot drift between the two.

import type { Gap } from "@/lib/gap-engine"

export const BRIEF_MAX_GAPS = 3
export const BRIEF_MAX_WORDS = 80
export const BRIEF_HEADLINE_MAX_WORDS = 20
export const BRIEF_NEXT_STEP_MAX_WORDS = 16

export interface BriefStep {
  gap: string
  next_step: string
}

export interface StructuredBrief {
  headline: string
  steps: BriefStep[]
  moreGaps: number
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

export function moreGapsLine(n: number): string | null {
  if (n <= 0) return null
  return n === 1 ? "1 more gap is shown in the cards above." : `${n} more gaps are shown in the cards above.`
}

export function totalBriefWords(brief: StructuredBrief): number {
  let n = countWords(brief.headline)
  for (const s of brief.steps) n += countWords(s.gap) + countWords(s.next_step)
  const more = moreGapsLine(brief.moreGaps)
  if (more) n += countWords(more)
  return n
}

const BANNED = /\b(transactional|postures?|headroom|leverag(e|es|ed|ing)|strategic value|operational layer|positioned|free)\b/i

function isOneSentence(s: string): boolean {
  return !/[.!?]\s+\S/.test(s.trim())
}

function numbersIn(s: string): string[] {
  return s.match(/\d+(?:\.\d+)?/g) ?? []
}

// Rejects any output that breaks the format rules, so a drifting response is
// retried or dropped rather than shown.
export function validateBrief(
  brief: StructuredBrief,
  briefGaps: Gap[],
  totalGaps: number,
  peerLabel: string,
): string | null {
  if (brief.steps.length !== briefGaps.length) return "step count"
  const all = [brief.headline, ...brief.steps.map((s) => s.next_step)]
  for (const t of all) {
    if (!t.trim()) return "empty field"
    if (/[\u2014]/.test(t)) return "em dash"
    if (/\bthis program\b/i.test(t)) return "this program"
    if (BANNED.test(t)) return "banned word"
    if (/[*#]/.test(t)) return "markdown"
    if (!isOneSentence(t)) return "more than one sentence"
  }
  if (countWords(brief.headline) > BRIEF_HEADLINE_MAX_WORDS) return "headline length"
  const headlineAllowed = new Set([String(totalGaps), ...numbersIn(peerLabel)])
  if (numbersIn(brief.headline).some((n) => !headlineAllowed.has(n))) return "headline figure"
  for (const s of brief.steps) {
    if (/\d/.test(s.next_step)) return "number in next step"
    if (countWords(s.next_step) > BRIEF_NEXT_STEP_MAX_WORDS) return "next step length"
  }
  if (totalBriefWords(brief) > BRIEF_MAX_WORDS) return "total length"
  return null
}
