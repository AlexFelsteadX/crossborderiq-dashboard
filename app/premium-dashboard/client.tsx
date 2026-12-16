"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import {
  TrendingUp,
  Lock,
  TrendingDown,
  Minus,
  Filter,
  RotateCcw,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Loader2,
  Download,
  ArrowLeft,
  X,
} from "lucide-react"
import { useSearchParams } from "next/navigation"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { GlobalNav } from "@/components/global-nav"
import { GlobalFooter } from "@/components/global-footer"
import { TrialBanner } from "@/components/trial-banner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { CircularGauge, formatPct } from "@/components/dashboard-ui"
import { mmiBand, bandScaleLabel } from "@/lib/scoring"
import { THEME_ORDER, themeForPillar, themeLabel, type WorkforceTheme } from "@/lib/workforce-themes"
import { exploreTeaser } from "@/lib/explore-teasers"
import type { Confidence, GroupedQuestion } from "@/lib/premium-breakdown-types"
import { FLAGSHIP_STATS, publicFlagshipParts, type PublicFlagshipStat } from "@/lib/flagship-stats"
import Link from "next/link"
import { WhatThisMeans } from "@/components/dashboard/what-this-means"
import { NewPill } from "@/components/dashboard/new-pill"
import { PremiumInfo } from "@/components/dashboard/premium-info"
import { QuestionInfo, type QuestionInfoVariant } from "@/components/dashboard/question-info"
import { LockedPanel, UNLOCK_HREF, UNLOCK_LINE } from "@/components/dashboard/locked-panel"
import { DashboardTabBar } from "@/components/dashboard/dashboard-tab-bar"
import { AskCbiq, CORPORATE_STARTER_QUESTIONS } from "@/components/dashboard/ask-cbiq"
import { GapAnalysisPanel, GAP_BRIEF_URL } from "./gap-analysis-panel"
import { YourScorePanel, type ExploreTarget, type MySummary } from "./your-score-panel"
import { CommunityPanel, type CommunityFocus, type ComposeRequest, type PulseBoard } from "./community-panel"
import type { PeerQuestionDraft } from "@/lib/ask-cbiq-signals"
import { hasPendingAsk, takePendingAsk } from "@/lib/pulse-handoff"
import { OVERVIEW_ASK_EXAMPLES, OVERVIEW_STARTER_ICONS, OVERVIEW_STARTER_QUESTIONS, OverviewPanel } from "./overview-panel"

type DashboardTab = "overview" | "score" | "trends" | "explore" | "community"

const DASHBOARD_TABS: { id: DashboardTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "score", label: "Your Score" },
  { id: "trends", label: "Trends" },
  { id: "explore", label: "Explore the Benchmark" },
  { id: "community", label: "Community" },
]

// Temporary master switch: hide every respondent-count / base-size display across
// the whole premium dashboard. Flip to `true` to restore all "n=" / base counts.
const SHOW_COUNTS = false

// =============================================================================
// TYPES (shapes returned by the five premium RPCs)
// Confidence and GroupedQuestion now live in lib/premium-breakdown-types.ts and
// are imported above so the free-page teaser can share them.
// =============================================================================

interface MmiRow {
  index_score: number
  defined_strategy: number
  aligned: number
  future: number
  tech_ai_maturity: number
  base_n: number
  confidence: Confidence
  overall_index: number
}

interface PillarRow {
  pillar: string
  short_name: string
  metric_label: string | null
  sort_order: number
  seg_pct: number // fraction 0–1
  seg_base_n: number
  overall_pct: number // fraction 0–1
  confidence: Confidence
}

interface BreakdownRow {
  q_code: string
  answer_option: string
  question_label: string
  hr_pillar: string
  vendor_pillar: string | null
  bucket: string | null
  seg_n: number
  seg_base_n: number
  seg_pct: number // fraction 0–1
  overall_base_n: number
  overall_pct: number // fraction 0–1
  confidence: Confidence
}

interface YoYRow {
  concept: string
  hr_pillar: string
  metric_label: string
  sort_order: number
  pct_2025: number // already 0–100
  pct_2026: number
  delta_pts: number
  base_2025: number
  base_2026: number
  confidence: Confidence
  ov_pct_2025: number
  ov_pct_2026: number
}

interface Filters {
  industry: string | null
  region: string | null
  size: string | null
  assignee: string | null
  traveller: string | null
  year: number
}

// =============================================================================
// FILTER OPTION LISTS (current wave) — labels passed verbatim as param values
// =============================================================================

const INDUSTRY_OPTIONS = [
  "Professional Services",
  "Technology & IT",
  "Financial Services",
  "Manufacturing & Industrial",
  "Retail & Consumer",
  "Healthcare & Life Sciences",
  "Energy & Utilities",
  "Media & Entertainment",
]
const REGION_OPTIONS = ["Americas", "Europe (Inc. UK & Ireland)", "Middle East", "Asia-Pacific (APAC & Australia)"]
const SIZE_OPTIONS = [
  "Fewer than 250",
  "250 – 999",
  "1,000 – 4,999",
  "5,000 – 9,999",
  "10,000 – 24,999",
  "25,000 – 49,999",
  "50,000+",
]
const ASSIGNEE_OPTIONS = ["1–50", "51–100", "101–500", "501–1,000", "More than 1,000"]
const TRAVELLER_OPTIONS = ["1–100", "101–500", "501–1,000", "1,001–5,000", "5,001–10,000", "More than 10,000"]

// =============================================================================
// QUESTION DIRECTIONALITY — where "above market" is genuinely BETTER (ahead),
// so ahead/behind interpretation (coloured) is valid. Everything else stays a
// neutral factual gap (muted grey, "above/below market", no judgment).
// =============================================================================

const DIRECTIONAL_UP_QCODES = new Set([
  "Q6",
  "Q16",
  "Q19",
  "Q20",
  "Q21",
  "Q23",
  "Q28",
  "Q34",
  "Q58",
  "Q66",
  "Q67",
])
// These two questions are directional only for SPECIFIC answers; all other answers are neutral.
const DIRECTIONAL_UP_ANSWERS: Record<string, string[]> = {
  E10: ["Using AI in production", "Piloting AI use cases"],
  E16: ["Yes — a dedicated Global Mobility / assignment management platform"],
}
// Everything else is neutral: show the factual gap (muted), never ahead/behind.

// Given a question's q_code and an answer's option label, returns whether THIS
// answer row should be treated as directional (ahead/behind interpretation valid).
function isDirectionalRow(qCode: string, answerOption: string): boolean {
  const code = (qCode ?? "").toUpperCase().trim()
  if (DIRECTIONAL_UP_QCODES.has(code)) return true
  const better = DIRECTIONAL_UP_ANSWERS[code]
  if (better && better.some((b) => b.trim() === (answerOption ?? "").trim())) return true
  return false
}

// DISPLAY-ONLY: reword a survey question label so it reads naturally after
// "whether ..." inside a comparison sentence. Strips a trailing question mark and,
// for yes/no question phrasings, inverts the leading auxiliary — e.g.
//   "Are you seeing a closer alignment...?" -> "whether you are seeing a closer alignment..."
//   "Is your GM function set up as a CoE?"   -> "whether your GM function is set up as a CoE"
//   "Do you measure Global Mobility ROI?"    -> "whether you measure Global Mobility ROI"
// Applied ONLY to interpolated question labels in these sentences — never to
// pillar names or answer options. Purely presentational; affects no computation.
function toWhetherClause(raw: string): string {
  let s = (raw ?? "").trim().replace(/\s*\?+\s*$/, "").trim()
  if (!s) return "whether this applies"

  // Only lowercase a leading word that is a function word (pronoun/determiner/
  // wh-word), so proper nouns like "Global Mobility" keep their capitalization.
  const decap = (str: string) => {
    const fw = str.split(/\s+/)[0] ?? ""
    const SAFE = /^(you|we|they|it|there|your|the|a|an|our|their|its|my|how|what|which|whether|do|does|did|is|are|was|were)$/i
    return SAFE.test(fw) ? str.charAt(0).toLowerCase() + str.slice(1) : str
  }

  const firstSpace = s.indexOf(" ")
  const firstWord = firstSpace === -1 ? s : s.slice(0, firstSpace)
  const afterFirst = firstSpace === -1 ? "" : s.slice(firstSpace + 1)

  if (/^(are|is|was|were|am)$/i.test(firstWord)) {
    const aux = firstWord.toLowerCase()
    if (/^(you|we|they|it|there)\b/i.test(afterFirst)) {
      // be-verb + pronoun: "Are you seeing X" -> "you are seeing X"
      const m = afterFirst.match(/^(\S+)(.*)$/)!
      s = `${m[1].toLowerCase()} ${aux}${m[2]}`
    } else {
      // be-verb + noun subject: relocate the auxiliary to just before the first
      // predicate cue (participle/gerund/adjective) so the subject noun phrase
      // stays intact. Prepositions are NOT treated as boundaries (they can be
      // part of the subject, e.g. "the scope and complexity of Global Mobility").
      const PREDICATE_CUE = /(ing|ed|en)$/i
      const IRREGULAR_CUE = /^(set|live|able|likely|ready|aware|open|keen)$/i
      const words = afterFirst.split(/\s+/)
      let boundary = words.length
      for (let i = 0; i < words.length; i++) {
        if (i === 0 && /^(your|the|a|an|our|their|its|my)$/i.test(words[i])) continue
        if (PREDICATE_CUE.test(words[i]) || IRREGULAR_CUE.test(words[i])) {
          boundary = i
          break
        }
      }
      const subject = words.slice(0, boundary).join(" ")
      const predicate = words.slice(boundary).join(" ")
      s = decap(predicate ? `${subject} ${aux} ${predicate}` : `${subject} ${aux}`)
    }
  } else if (/^(do|does|did)$/i.test(firstWord)) {
    // do-support: drop the dummy auxiliary. "Do you measure X" -> "you measure X"
    s = decap(afterFirst)
  } else {
    s = decap(s)
  }

  return `whether ${s}`
}

// Pillars where above-market does NOT mean "better", so ahead/behind language is
// invalid. Show a neutral factual gap instead. Matched by name string, as pillars
// carry no code.
const NEUTRAL_PILLAR_MATCHERS = [/operational pressure/i, /leadership expectation/i]

function isDirectionalPillar(p: { pillar: string; short_name: string }): boolean {
  const hay = `${p.pillar} ${p.short_name}`
  return !NEUTRAL_PILLAR_MATCHERS.some((re) => re.test(hay))
}

// DISPLAY-ONLY: editorial statement labels for breakdown question headers, keyed
// by question code. Consulted ONLY at render time for the header text — never for
// matching, sorting, directionality, summaries, or any data lookup.
const BREAKDOWN_STATEMENT_LABELS: Record<string, string> = {
  Q6: "Whether Global Mobility is set up as a Center of Excellence",
  Q8: "The role of the Global Mobility function",
  Q10: "How the Global Mobility function is structured",
  Q12: "Where Global Mobility sits in the organization",
  Q14: "Global Mobility team size",
  Q15: "How Global Mobility resourcing has changed in the past 12 months",
  Q16: "Whether Global Mobility and the talent function are aligning more closely",
  Q17: "How the role of Global Mobility professionals is evolving",
  Q18: "The emerging skills Global Mobility professionals will need",
  Q19: "Whether organizations have a defined Global Mobility strategy",
  Q20: "How well Global Mobility strategy aligns with organizational strategy",
  Q21: "Whether Global Mobility is embedded in the Employee Value Proposition",
  Q22: "Whether the scope and complexity of Global Mobility is expected to grow",
  Q23: "How far Global Mobility programs embrace ESG goals and practices",
  Q24: "Top Global Mobility goals for 2025",
  Q25: "Top Global Mobility goals for 2026",
  Q26: "The top barriers to achieving Global Mobility priorities in 2026",
  Q28: "Whether organizations measure Global Mobility ROI",
  Q29: "How Global Mobility ROI is measured",
  Q30: "How Global Mobility is used in talent development programs",
  Q31: "The policy types organizations hold within their Global Mobility program",
  Q32: "Whether organizations are reviewing or redesigning their Global Mobility policies",
  Q33: "Which policies are being reviewed or redesigned",
  Q34: "Whether organizations are focused on introducing more policy flexibility",
  Q35: "How organizations structure their Global Mobility policies",
  Q36: "The flexible options offered for long-term assignments",
  Q37: "The move types applicable to programs in the coming 12 months",
  Q38: "The flexible benefits organizations offer employees",
  Q39: "How move type volumes are expected to change in the coming 12 months",
  Q40: "Whether programs use assignment management technology",
  Q41: "Which assignment management systems are in use",
  Q43: "Whether organizations are considering purchasing assignment management technology",
  Q46: "Whether Global Mobility is seen as becoming more human-centric or more AI-led",
  Q47: "The main barriers to using technology in Global Mobility programs",
  Q49: "The tasks organizations outsource to vendor partners",
  Q51: "How vendor partners contribute to Global Mobility success",
  Q52: "Whether organizations have recently run, or are planning, an RFP",
  Q53: "The reasons organizations go to RFP",
  Q55: "The biggest challenges organizations face with RFPs",
  Q57: "Whether organizations support International Remote Work",
  Q58: "Whether organizations have a formal International Remote Work policy",
  Q59: "Whether organizations plan to develop a formal International Remote Work policy",
  Q60: "The situations in which International Remote Work is permitted",
  Q62: "Whether legal working rights are required in the International Remote Work location",
  Q63: "Whether a maximum period applies to International Remote Work",
  Q64: "The maximum period permitted for International Remote Work",
  Q66: "Whether organizations have a formal International Remote Work approval system",
  Q67: "Whether organizations track their International Remote Work population",
  Q68: "Whether organizations analyze International Remote Work data for talent attraction and retention",
  Q69: "The analysis conducted on International Remote Work programs",
  Q71: "Whether organizations have a Business Traveler policy",
  Q72: "Who owns the Business Traveler program",
  Q73: "Annual Business Travel trip volumes",
  E6: "The leadership expectations rising most for mobility teams",
  E7: "What is creating the greatest operational pressure for Global Mobility",
  E8: "The employee expectations rising most significantly",
  E9: "The current state of organizations' mobility programs",
  E10: "How organizations are using AI in Global Mobility today",
  E11: "The areas where organizations are using AI",
  E13: "Where organizations expect the greatest operational investment over the next 12\u201318 months",
  E14: "Annual long-term assignment and permanent transfer volumes",
  E15: "Annual short-term assignment and business traveler volumes",
  E16: "How organizations use technology to manage Global Mobility",
  // Experience & Outcomes — six keys opened this month. Keys are uppercased here
  // because displayQuestionLabel() looks them up by the uppercased q_code.
  OUTLOOK_CONFIDENCE: "Pressure outlook",
  PROGRAM_ANNUAL_SPEND: "Total annual program spend",
  SUCCESS_MEASURES: "How success is measured",
  EXPERIENCE_PROVISIONS: "Experience provision",
  EE_EXPERIENCE_PRIORITY: "Leadership priority: assignee experience",
  EE_EXPERIENCE_INVESTMENT_CHANGE: "Experience budget outlook",
}

// Mirrors isDirectionalRow's case-normalisation (q_code casing is inconsistent).
function displayQuestionLabel(qCode: string, fallbackLabel: string): string {
  const code = (qCode ?? "").toUpperCase().trim()
  return BREAKDOWN_STATEMENT_LABELS[code] ?? fallbackLabel
}

const DEFAULT_FILTERS: Filters = {
  industry: null,
  region: null,
  size: null,
  assignee: null,
  traveller: null,
  year: 2026,
}

// =============================================================================
// SMALL PRESENTATIONAL HELPERS
// =============================================================================

// Amber "limited sample" chip.
function LimitedChip({ base }: { base: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400">
      Limited sample{SHOW_COUNTS && ` (n=${base})`}
    </span>
  )
}

// Muted "showing overall" fallback note.
function FallbackNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] text-slate-500 italic ${className}`}>
      Not enough organizations in this segment — showing overall
    </p>
  )
}

// The benchmark section opened this month. Named once so the section render, its
// NEW pill, and its caption stay in sync. Must match a THEME_ORDER entry.
const NEW_SECTION_NAME: WorkforceTheme = "Experience & Outcomes"
const NEW_SECTION_CAPTION = "Opened this month. Early readings, growing with every event registration."

// Resolve which figure to show given a confidence value.
// CBIQ publishing rule: every figure states its base. Below the reporting floor
// (n < 10) we never present a number as a finding. The RPCs already return the
// distinct-respondent base (count of distinct response_ref), filtered to the
// active segment, so these render straight from state.
const REPORTING_FLOOR = 10

function baseText(base: number | null | undefined, multiSelect = false): string {
  const n = typeof base === "number" && Number.isFinite(base) ? Math.round(base) : null
  if (n === null || n < REPORTING_FLOOR) return "Base below reporting floor"
  return `Base: ${n.toLocaleString()} leaders${multiSelect ? " \u00b7 multiple selections" : ""}`
}

// Year/wave-scoped variant: each wave states its own base separately.
function waveBaseText(label: string, base: number | null | undefined): string {
  const n = typeof base === "number" && Number.isFinite(base) ? Math.round(base) : null
  if (n === null || n < REPORTING_FLOOR) return `${label} base below reporting floor`
  return `${label} base: ${n.toLocaleString()} leaders`
}

function BaseLine({
  base,
  multiSelect = false,
  className = "",
}: {
  base: number | null | undefined
  multiSelect?: boolean
  className?: string
}) {
  return <p className={`text-[11px] text-slate-500 ${className}`}>{baseText(base, multiSelect)}</p>
}

function resolve(confidence: Confidence, segValue: number, overallValue: number) {
  const suppressed = confidence === "suppressed"
  return {
    value: suppressed ? overallValue : segValue,
    isFallback: suppressed,
    isLimited: confidence === "limited",
  }
}

// =============================================================================
// FILTER SELECT
// =============================================================================

function FilterSelect({
  label,
  value,
  options,
  onChange,
  dimmed = false,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
  dimmed?: boolean
}) {
  return (
    <div className={dimmed ? "opacity-60" : ""}>
      <label className="block text-xs font-medium text-slate-400 mb-1.5">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-primary/30 bg-brand-navy px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/50"
      >
        <option value="All">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  )
}

// =============================================================================
// BLOCK 3 — BREAKDOWN QUESTION CARD (segment vs overall)
// =============================================================================

function PremiumQuestionCard({ q, isFiltered }: { q: GroupedQuestion; isFiltered: boolean }) {
  const suppressed = q.confidence === "suppressed"

  // Agreement-scale cards lead with a summary figure; the full per-point
  // distribution is kept reachable but secondary, behind this toggle.
  const [showDistribution, setShowDistribution] = useState(false)

  // Long multi-select cards show only the top options by default; the rest are
  // revealed behind this toggle.
  const [showAllOptions, setShowAllOptions] = useState(false)

  // The overall/benchmark comparison is only meaningful when a segment filter is
  // active. With no filter the segment IS the whole population, so we show a single
  // percentage and hide the "(all X%)" text, the benchmark marker, and its legend.
  const showComparison = !suppressed && isFiltered

  // Per-row primary percentage (matches the figure each row already displays).
  const shownPct = (answer: GroupedQuestion["answers"][number]) =>
    Math.round((suppressed ? answer.overallPct : answer.segPct) * 100)

  // Agreement-scale detection: every option is a single digit, >=4 distinct
  // values, and the maximum numeric option is exactly 7.
  const distinctOptions = Array.from(new Set(q.answers.map((a) => a.option)))
  const numericValues = distinctOptions.map((o) => Number(o))
  const isAgreementScale =
    distinctOptions.length >= 4 &&
    distinctOptions.every((o) => /^[0-9]$/.test(o)) &&
    Math.max(...numericValues) === 7
  const lowestValue = isAgreementScale ? Math.min(...numericValues) : null

  // Direction-matrix detection: every option is "<move type>: <direction>" split on
  // the LAST ": ", the suffix is one of the four directions, and there are >=2 move types.
  const DIRECTION_ORDER = ["Increase", "Remain the same", "Decrease", "Not applicable"] as const
  const DIRECTION_COLORS: Record<(typeof DIRECTION_ORDER)[number], string> = {
    Increase: "#1D9E75",
    "Remain the same": "#888780",
    Decrease: "#D85A30",
    "Not applicable": "#D3D1C7",
  }
  const canonDirection = (suffix: string): (typeof DIRECTION_ORDER)[number] | null => {
    switch (suffix.trim().toLowerCase()) {
      case "increase":
        return "Increase"
      case "remain the same":
        return "Remain the same"
      case "decrease":
        return "Decrease"
      case "not applicable":
        return "Not applicable"
      default:
        return null
    }
  }
  const splitMatrixOption = (option: string) => {
    const idx = option.lastIndexOf(": ")
    if (idx === -1) return null
    const dir = canonDirection(option.slice(idx + 2))
    if (!dir) return null
    return { prefix: option.slice(0, idx).trim(), direction: dir }
  }
  const parsedMatrix = q.answers.map((a) => ({ a, parts: splitMatrixOption(a.option) }))
  const isDirectionMatrix =
    !isAgreementScale &&
    parsedMatrix.length > 0 &&
    parsedMatrix.every((p) => p.parts !== null) &&
    new Set(parsedMatrix.map((p) => p.parts!.prefix)).size >= 2

  // Build one stacked row per move type (only when it's a direction matrix).
  const matrixRows = isDirectionMatrix
    ? (() => {
        const rawPct = (a: GroupedQuestion["answers"][number]) =>
          suppressed ? a.overallPct : a.segPct
        const groups = new Map<string, Record<(typeof DIRECTION_ORDER)[number], number>>()
        const order: string[] = []
        for (const { a, parts } of parsedMatrix) {
          if (!parts) continue
          if (!groups.has(parts.prefix)) {
            groups.set(parts.prefix, {
              Increase: 0,
              "Remain the same": 0,
              Decrease: 0,
              "Not applicable": 0,
            })
            order.push(parts.prefix)
          }
          groups.get(parts.prefix)![parts.direction] += rawPct(a)
        }
        return order
          .map((prefix) => {
            const sums = groups.get(prefix)!
            const total =
              sums.Increase + sums["Remain the same"] + sums.Decrease + sums["Not applicable"]
            // Normalise within the move type so its four segments fill 100%.
            const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0)
            const segments = DIRECTION_ORDER.map((dir) => ({ dir, width: pct(sums[dir]) }))
            const net = Math.round(pct(sums.Increase) - pct(sums.Decrease))
            return { prefix, segments, net }
          })
          .sort((a, b) => b.net - a.net)
      })()
    : null

  // Multi-select detection: NOT an agreement scale, and the shown percentages
  // sum to more than 115% (single-select questions sum to ~100%).
  const isMultiSelect =
    !isAgreementScale && !isDirectionMatrix && q.answers.reduce((s, a) => s + shownPct(a), 0) > 115

  // Single-response cards only: note when rounded percentages don't total exactly 100.
  const roundedTotal = q.answers.reduce((s, a) => s + shownPct(a), 0)
  const showRoundingNote = !isMultiSelect && !isDirectionMatrix && roundedTotal !== 100

  // Low-base annotation (non-agreement-scale cards only): flag any answer cell
  // based on fewer than 5 respondents.
  const LOW_BASE = 5
  const hasLowBaseCell = !isAgreementScale && q.answers.some((a) => a.segN < LOW_BASE)

  // Agreement scale -> sort by numeric value descending (7 at top).
  // Otherwise -> existing count-sorted behaviour (segment, or overall when suppressed).
  const answers = isAgreementScale
    ? [...q.answers].sort((a, b) => Number(b.option) - Number(a.option))
    : [...q.answers].sort((a, b) =>
        suppressed ? b.overallPct - a.overallPct : b.segPct - a.segPct,
      )

  // Long multi-select questions (more than 6 options) collapse to their top few
  // by segment percentage by default, since readers care about the leaders. The
  // answers array is already sorted descending, so slicing takes the top rows.
  const TOP_OPTIONS = 5
  const isLongMultiSelect = isMultiSelect && q.answers.length > 6
  const visibleAnswers =
    isLongMultiSelect && !showAllOptions ? answers.slice(0, TOP_OPTIONS) : answers

  // Single-row guard: a question with exactly one answer row at or near 100%
  // must not render as a lone full-width bar, since that reads as a striking
  // finding when it is really just an unanimous or overall figure. Render it as
  // a short factual sentence instead.
  const singleDominantRow =
    !isAgreementScale && q.answers.length === 1 && shownPct(q.answers[0]) >= 95

  // Divergence highlighting applies only to the STANDARD answer-bar rows when a
  // segment comparison is active. Agreement-scale cards (and the early-returned
  // direction matrix) are left exactly as-is.
  const enableDivergence = showComparison && !isAgreementScale
  const NOTABLE_PTS = 10

  // Summary built from the same primary percentages each row displays (each rounded, then summed).
  const agreementSummary = isAgreementScale
    ? [
        {
          label: "Strongly agree (6–7)",
          value: q.answers.filter((a) => Number(a.option) >= 6).reduce((s, a) => s + shownPct(a), 0),
        },
        {
          label: "Agree side (5–7)",
          value: q.answers.filter((a) => Number(a.option) >= 5).reduce((s, a) => s + shownPct(a), 0),
        },
        {
          label: "Disagree (0–3)",
          value: q.answers.filter((a) => Number(a.option) <= 3).reduce((s, a) => s + shownPct(a), 0),
        },
      ]
    : null

  // Strong-agreement headline for agreement-scale cards: scale points 6-7, the
  // same "strong agreement" definition the Mobility Maturity Index uses, so the
  // dashboard stays internally consistent. Comparison mirrors the bar version.
  const strongAgree = isAgreementScale
    ? (() => {
        const segRaw = q.answers
          .filter((a) => Number(a.option) >= 6)
          .reduce((s, a) => s + a.segPct, 0)
        const overallRaw = q.answers
          .filter((a) => Number(a.option) >= 6)
          .reduce((s, a) => s + a.overallPct, 0)
        const shown = Math.round((suppressed ? overallRaw : segRaw) * 100)
        const overallShown = Math.round(overallRaw * 100)
        const divergence = Math.round((segRaw - overallRaw) * 100)
        const notable = showComparison && q.segBaseN >= LOW_BASE && Math.abs(divergence) >= NOTABLE_PTS
        const directional = isDirectionalRow(q.qCode, "7")
        return { shown, overallShown, divergence, notable, directional }
      })()
    : null

  const questionInfo = (variant?: QuestionInfoVariant) => (
    <QuestionInfo
      questionText={displayQuestionLabel(q.qCode, q.questionLabel)}
      multiSelect={isMultiSelect}
      base={suppressed ? q.overallBaseN : q.segBaseN}
      fallback={suppressed}
      variant={variant}
    />
  )

  if (isDirectionMatrix && matrixRows) {
    const netLabel = (net: number) =>
      net > 0 ? `net +${net}` : net < 0 ? `net \u2212${Math.abs(net)}` : "net 0"
    return (
      <div className="rounded-lg border border-slate-800/50 bg-brand-navy/30 p-5">
        <div className="flex items-start justify-between gap-3 mb-1">
          <h4 className="text-sm font-medium text-slate-200 leading-tight">
          {displayQuestionLabel(q.qCode, q.questionLabel)}
        </h4>
          {questionInfo("moveType")}
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <BaseLine base={suppressed ? q.overallBaseN : q.segBaseN} />
          {q.confidence === "limited" && <LimitedChip base={q.segBaseN} />}
        </div>

        {/* Direction legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-4">
          {DIRECTION_ORDER.map((dir) => (
            <span key={dir} className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: DIRECTION_COLORS[dir] }}
              />
              {dir}
            </span>
          ))}
        </div>

        <div className="space-y-3">
          {matrixRows.map((row) => (
            <div key={row.prefix} className="grid grid-cols-[9rem_1fr_4rem] items-center gap-3">
              <span className="text-xs text-slate-300 truncate" title={row.prefix}>
                {row.prefix}
              </span>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#1a3344]">
                {row.segments
                  .filter((s) => s.width > 0)
                  .map((s) => (
                    <div
                      key={s.dir}
                      className="h-full"
                      style={{ width: `${s.width}%`, backgroundColor: DIRECTION_COLORS[s.dir] }}
                      title={`${s.dir} ${Math.round(s.width)}%`}
                    />
                  ))}
              </div>
              <span className="text-xs font-medium text-slate-200 text-right tabular-nums">
                {netLabel(row.net)}
              </span>
            </div>
          ))}
        </div>

        {suppressed && <FallbackNote className="mt-3" />}
      </div>
    )
  }

  // Yes/No questions: exactly two options that (ignoring case/whitespace) are
  // "Yes" and "No". These render as a single prominent Yes figure rather than
  // two competing bars.
  const yesNoNorm = q.answers.map((a) => a.option.trim().toLowerCase())
  const isYesNo =
    q.answers.length === 2 && yesNoNorm.includes("yes") && yesNoNorm.includes("no")

  if (isYesNo) {
    const yes = q.answers.find((a) => a.option.trim().toLowerCase() === "yes")!
    const no = q.answers.find((a) => a.option.trim().toLowerCase() === "no")!
    const yesShown = shownPct(yes)
    const noShown = shownPct(no)
    const yesOverall = Math.round(yes.overallPct * 100)
    // Signed gap from the market, in percentage points (matches the bar version).
    const divergence = Math.round((yes.segPct - yes.overallPct) * 100)
    const notable = showComparison && yes.segN >= LOW_BASE && Math.abs(divergence) >= NOTABLE_PTS
    const directional = isDirectionalRow(q.qCode, yes.option)
    return (
      <div className="rounded-lg border border-slate-800/50 bg-brand-navy/30 p-5">
        <div className="flex items-start justify-center gap-3 mb-1">
          <h4 className="text-sm font-medium text-slate-200 leading-tight text-center">
            {displayQuestionLabel(q.qCode, q.questionLabel)}
          </h4>
          {questionInfo()}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
          <BaseLine base={suppressed ? q.overallBaseN : q.segBaseN} />
          {q.confidence === "limited" && <LimitedChip base={q.segBaseN} />}
        </div>

        {/* Small circular gauge for the Yes figure, matching the dashboard's
            visual language. Gauge and supporting text are centered as a group. */}
        <div className="flex flex-col items-center text-center gap-3 py-2">
          <CircularGauge value={yesShown} max={100} size={96} stroke={9} label={`${yesShown}%`} />
          <div>
            <p className="text-sm font-medium text-slate-300">Yes</p>

            {/* Market comparison — only when a filter yields a meaningful
                comparison. Emerald ahead / amber behind for directional rows with
                an adequate base; muted grey when in line, non-directional, or low
                base. */}
            {showComparison &&
              (Math.abs(divergence) < NOTABLE_PTS ? (
                <p className="text-xs text-slate-400 mt-1">in line with market</p>
              ) : (
                <p
                  className={`text-xs font-medium mt-1 inline-flex items-center gap-0.5 ${
                    notable && directional ? "text-primary" : "text-slate-400"
                  }`}
                >
                  {notable &&
                    directional &&
                    (divergence > 0 ? (
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-3 w-3" aria-hidden="true" />
                    ))}
                  vs {yesOverall}% market
                </p>
              ))}

            {/* Muted split: remainder is No */}
            <p className="text-[11px] text-slate-500 mt-2">No {noShown}%</p>
          </div>
        </div>

        {suppressed && <FallbackNote className="mt-3" />}
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-slate-800/50 bg-brand-navy/30 p-5">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h4 className="text-sm font-medium text-slate-200 leading-tight">
          {displayQuestionLabel(q.qCode, q.questionLabel)}
        </h4>
        {questionInfo(isAgreementScale ? "agreementScale" : undefined)}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <BaseLine base={suppressed ? q.overallBaseN : q.segBaseN} multiSelect={isMultiSelect} />
        {q.confidence === "limited" && <LimitedChip base={q.segBaseN} />}
      </div>

      {isMultiSelect && (
        <p className="text-[11px] text-slate-500 mb-3 -mt-1">
          Multiple answers allowed · percentages total more than 100%
        </p>
      )}

      {/* Summary-led headline: strong agreement (6-7) as a prominent gauge,
          matching the dashboard's visual language, with the market comparison
          in the existing ahead/behind semantic style. */}
      {strongAgree && (
        <div className="flex flex-col items-center text-center gap-3 py-2 mb-4">
          <CircularGauge
            value={strongAgree.shown}
            max={100}
            size={96}
            stroke={9}
            label={`${strongAgree.shown}%`}
          />
          <div>
            <p className="text-sm font-medium text-slate-300">agree strongly</p>
            {showComparison &&
              (Math.abs(strongAgree.divergence) < NOTABLE_PTS ? (
                <p className="text-xs text-slate-400 mt-1">in line with market</p>
              ) : (
                <p
                  className={`text-xs font-medium mt-1 inline-flex items-center gap-0.5 ${
                    strongAgree.notable && strongAgree.directional ? "text-primary" : "text-slate-400"
                  }`}
                >
                  {strongAgree.notable &&
                    strongAgree.directional &&
                    (strongAgree.divergence > 0 ? (
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-3 w-3" aria-hidden="true" />
                    ))}
                  vs {strongAgree.overallShown}% market
                </p>
              ))}
          </div>
        </div>
      )}

      {agreementSummary && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          {agreementSummary.map((s) => (
            <div
              key={s.label}
              className="rounded-lg border border-primary/15 bg-brand-navy-3/50 px-3 py-2"
            >
              <p className="text-base font-semibold text-slate-200">{s.value}%</p>
              <p className="text-[11px] text-slate-500 leading-tight">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Full per-point distribution: always shown for non-agreement cards;
          behind a toggle (secondary) for agreement-scale cards. */}
      {isAgreementScale && (
        <button
          type="button"
          onClick={() => setShowDistribution((v) => !v)}
          className={`inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors ${
            showDistribution ? "mb-3" : ""
          }`}
          aria-expanded={showDistribution}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showDistribution ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
          {showDistribution ? "Hide distribution" : "Show distribution"}
        </button>
      )}

      {suppressed && (
        <p className="border border-slate-700/60 rounded-md px-3 py-2 text-xs text-slate-400 mb-3">
          Not enough organizations in this segment to compare. Showing the overall benchmark.
        </p>
      )}

      {(!isAgreementScale || showDistribution) &&
        (singleDominantRow ? (
          <p className="text-sm text-slate-300">
            {`Overall, ${shownPct(q.answers[0])}% answered '${q.answers[0].option}'`}
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleAnswers.map((answer, idx) => {
          const segDisplay = Math.round(answer.segPct * 100)
          const overallDisplay = Math.round(answer.overallPct * 100)
          const shown = suppressed ? overallDisplay : segDisplay
          // Signed gap from the market, in percentage points.
          const divergence = Math.round((answer.segPct - answer.overallPct) * 100)
          // Notable = 10+ points from market, reliable base, comparison active.
          const notable =
            enableDivergence && answer.segN >= LOW_BASE && Math.abs(divergence) >= NOTABLE_PTS
          // Gently de-emphasise the in-line rows so notable ones dominate.
          const deEmphasize = enableDivergence && !notable
          // Anchor the agreement-scale endpoints.
          let optionLabel = answer.option
          if (isAgreementScale) {
            if (Number(answer.option) === 7) optionLabel = `${answer.option} · strongly agree`
            else if (Number(answer.option) === lowestValue)
              optionLabel = `${answer.option} · strongly disagree`
          }
          return (
            <div key={idx} className={deEmphasize ? "opacity-60 transition-opacity" : undefined}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400 truncate pr-2">{optionLabel}</span>
                <span className="text-slate-200 font-medium shrink-0">
                  {shown}%
                  {showComparison && (
                    <span className="text-slate-500 font-normal ml-1.5">(all {overallDisplay}%)</span>
                  )}
                  {notable &&
                    (isDirectionalRow(q.qCode, answer.option) ? (
                      // Directional: above market is genuinely better → ahead/behind, coloured.
                      <span className="inline-flex items-center gap-0.5 font-medium ml-1.5 text-primary">
                        {divergence > 0 ? (
                          <TrendingUp className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="h-3 w-3" aria-hidden="true" />
                        )}
                        {Math.abs(divergence)} pts {divergence > 0 ? "above" : "below"}
                      </span>
                    ) : (
                      // Neutral: just a profile difference, not a judgment → muted, factual.
                      <span className="font-normal ml-1.5 text-slate-400">
                        {Math.abs(divergence)} pts {divergence > 0 ? "above" : "below"} market
                      </span>
                    ))}
                  {SHOW_COUNTS && !isAgreementScale && answer.segN < LOW_BASE && (
                    <span className="text-slate-500 font-normal ml-1.5">· n={answer.segN}</span>
                  )}
                </span>
              </div>
              <div className="relative h-2 bg-[#1a3344] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${suppressed ? "bg-slate-500/70" : "bg-gradient-to-r from-primary to-primary/70"}`}
                  style={{ width: `${Math.min(shown, 100)}%` }}
                />
                {/* Faint overall marker (only meaningful on a filtered segment view) */}
                {showComparison && (
                  <span
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-300/70"
                    style={{ left: `${Math.min(overallDisplay, 100)}%` }}
                    title={`Overall ${overallDisplay}%`}
                  />
                )}
              </div>
            </div>
          )
        })}
          </div>
        ))}

      {isLongMultiSelect && (
        <button
          type="button"
          onClick={() => setShowAllOptions((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors mt-3"
          aria-expanded={showAllOptions}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showAllOptions ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
          {showAllOptions ? "Show top 5 only" : `Show all ${q.answers.length} options`}
        </button>
      )}

      {showComparison && (!isAgreementScale || showDistribution) && (
        <p className="text-[10px] text-slate-500 mt-3">
          Teal = your segment · marker = overall benchmark
        </p>
      )}
      {showRoundingNote && (!isAgreementScale || showDistribution) && (
        <p className="text-[10px] text-slate-500 mt-3">
          Percentages are rounded and may not total 100%.
        </p>
      )}
      {SHOW_COUNTS && hasLowBaseCell && (
        <p className="text-[10px] text-slate-500 mt-3">
          n shown where a cell is based on fewer than 5 responses.
        </p>
      )}
    </div>
  )
}

// Collapsible themed section — matches the Contributor dashboard accordion.
// Count of questions in a section that show a reportable segment-vs-market
// difference. Mirrors the thresholds used by the section headline summary below.
function countSegmentFindings(questions: GroupedQuestion[], isFiltered: boolean): number {
  if (!isFiltered) return 0
  const NOTABLE = 0.1
  const LOW_BASE = 5
  let count = 0
  for (const q of questions) {
    if (q.confidence === "suppressed") continue
    const hasFinding = q.answers.some(
      (a) =>
        a.segN >= LOW_BASE &&
        isDirectionalRow(q.qCode, a.option) &&
        Math.abs(a.segPct - a.overallPct) >= NOTABLE,
    )
    if (hasFinding) count++
  }
  return count
}

// Focused pillar view: renders a single section's questions expanded (no accordion
// of its own). The overview grid and focus header are owned by the page below.
function BreakdownSection({
  questions,
  isFiltered,
}: {
  questions: GroupedQuestion[]
  isFiltered: boolean
}) {
  // Per-section headline — comments ONLY on directional questions (where
  // ahead/behind is meaningful via isDirectionalRow). Descriptive sections
  // produce no summary at all.
  const directionalSummary = (() => {
    if (!isFiltered) return null
    const NOTABLE = 0.1
    const LOW_BASE = 5
    let bestAhead: { label: string; gap: number } | null = null
    let bestBehind: { label: string; gap: number } | null = null
    for (const q of questions) {
      if (q.confidence === "suppressed") continue
      // Whole-question directional codes read best as the question topic;
      // answer-specific cases (E10/E16) read best as the answer option.
      const wholeQuestionDirectional = isDirectionalRow(q.qCode, "__never_matches__")
      for (const a of q.answers) {
        if (a.segN < LOW_BASE) continue
        if (!isDirectionalRow(q.qCode, a.option)) continue
        const gap = a.segPct - a.overallPct
        // Question-level directional codes read as the question topic, reworded to
        // follow "whether ..."; answer-specific cases read as the raw answer option.
        const label = wholeQuestionDirectional ? toWhetherClause(q.questionLabel) : a.option
        if (gap >= NOTABLE && (!bestAhead || gap > bestAhead.gap)) bestAhead = { label, gap }
        if (gap <= -NOTABLE && (!bestBehind || gap < bestBehind.gap)) bestBehind = { label, gap }
      }
    }
    if (!bestAhead && !bestBehind) return null
    return { bestAhead, bestBehind }
  })()

  const summaryNode = directionalSummary
    ? directionalSummary.bestAhead && directionalSummary.bestBehind
      ? (
          <>
            In this area your segment sits above the market for similar organizations on{" "}
            <span className="font-semibold text-slate-200">{directionalSummary.bestAhead.label}</span>, and below on{" "}
            <span className="font-semibold text-slate-200">{directionalSummary.bestBehind.label}</span>.
          </>
        )
      : directionalSummary.bestAhead
        ? (
            <>
              In this area your segment sits above the market for similar organizations, most notably on{" "}
              <span className="font-semibold text-slate-200">{directionalSummary.bestAhead.label}</span>.
            </>
          )
        : (
            <>
              In this area your segment sits below the market for similar organizations, most notably on{" "}
              <span className="font-semibold text-slate-200">{directionalSummary.bestBehind!.label}</span>.
            </>
          )
    : null

  return (
    <section className="rounded-xl border border-l-4 border-l-primary/70 border-y border-r border-slate-700/50 bg-brand-navy-2/70 overflow-hidden shadow-sm">
      <div className="px-5 pb-5 pt-5">
        {summaryNode && (
          <div className="flex items-start gap-2.5 rounded-xl rounded-l-none border border-slate-700/60 border-l-2 border-l-primary/50 bg-slate-800/40 px-4 py-3 mb-4">
            <img
              src="/cbiq-mark.png"
              alt=""
              aria-hidden="true"
              width={18}
              height={18}
              className="h-[18px] w-[18px] shrink-0 mt-0.5"
            />
            <p className="flex-1 text-sm text-slate-200 leading-relaxed text-pretty">{summaryNode}</p>
            <span className="shrink-0">
              <PremiumInfo id="breakdownSummary" />
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {questions.map((q) => (
            <PremiumQuestionCard key={q.qCode} q={q} isFiltered={isFiltered} />
          ))}
        </div>
      </div>
    </section>
  )
}

// =============================================================================
// BLOCK 4 — YOY TREND CARD
// =============================================================================

// Display-only: expand jargon acronyms in YoY labels for a senior audience.
// This NEVER touches the underlying data — it is applied only at render time,
// and is not used for matching, keying, filtering, or lookups.
const YOY_ACRONYM_EXPANSIONS: [RegExp, string][] = [
  [/\bIRW\b/g, "International Remote Work"],
  [/\bRMC\b/g, "Relocation Management Company"],
  [/\bEVP\b/g, "Employee Value Proposition"],
  [/\bGM\b/g, "Global Mobility"],
]

function expandYoYLabel(label: string): string {
  let out = label
  for (const [pattern, replacement] of YOY_ACRONYM_EXPANSIONS) {
    out = out.replace(pattern, replacement)
  }
  return out
}

const YOY_MIN_SEGMENT_BASE = 10

function YoYTrendCard({ row, note }: { row: YoYRow; note?: string }) {
  const suppressed = row.confidence === "suppressed"
  const p2025 = suppressed ? row.ov_pct_2025 : row.pct_2025
  const p2026 = suppressed ? row.ov_pct_2026 : row.pct_2026
  const delta = suppressed ? Math.round((row.ov_pct_2026 - row.ov_pct_2025) * 10) / 10 : row.delta_pts

  const isPositive = delta > 0
  const isNegative = delta < 0
  const borderColor = isPositive
    ? "border-l-primary/70"
    : isNegative
      ? "border-l-red-500/60"
      : "border-l-slate-600/50"
  const deltaColor = isPositive ? "text-primary" : isNegative ? "text-red-400" : "text-slate-400"
  const DeltaIcon = isPositive ? TrendingUp : isNegative ? TrendingDown : Minus

  const maxVal = Math.max(p2025, p2026, 1)
  const bar2025 = (p2025 / maxVal) * 40
  const bar2026 = (p2026 / maxVal) * 40

  return (
    <div
      className={`rounded-xl border border-slate-700/50 border-l-4 ${borderColor} bg-brand-navy-2/40 p-5 transition-all duration-200`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 pr-3">
          <p className="text-sm font-medium text-slate-200 leading-tight">{expandYoYLabel(row.concept)}</p>
          {row.metric_label && (
            <p className="text-xs text-slate-400 mt-0.5">{expandYoYLabel(row.metric_label)}</p>
          )}
        </div>
        <div className={`flex items-center gap-1.5 ${deltaColor}`}>
          <DeltaIcon className="h-5 w-5" />
          <span className="text-lg font-bold">
            {delta > 0 ? "+" : ""}
            {delta}
          </span>
          <span className="text-xs font-medium">pts</span>
        </div>
      </div>

      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-3">
          <div>
            <span className="text-xl font-bold text-slate-400">{Math.round(p2025)}%</span>
            <span className="text-[10px] text-slate-500 ml-1">2025</span>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-slate-600 mb-1 -rotate-90" />
          <div>
            <span className="text-xl font-bold text-primary drop-shadow-[0_0_10px_rgb(var(--brand-teal-rgb)_/_0.3)]">
              {Math.round(p2026)}%
            </span>
            <span className="text-[10px] text-slate-500 ml-1">2026</span>
          </div>
        </div>
        <div className="flex items-end gap-1 h-10">
          <div className="w-3 bg-slate-600/50 rounded-t" style={{ height: `${bar2025}px` }} title="2025" />
          <div className="w-3 bg-primary rounded-t" style={{ height: `${bar2026}px` }} title="2026" />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-slate-500">
          {waveBaseText("2025", row.base_2025)} {"\u00b7"} {waveBaseText("2026", row.base_2026)}
        </span>
        {row.confidence === "limited" && <LimitedChip base={row.base_2026} />}
      </div>
      {suppressed && !note && <FallbackNote className="mt-2" />}
      {note && <p className="mt-2 text-[11px] leading-snug text-amber-300/90">{note}</p>}
    </div>
  )
}

// Free-tier rows past the first two arrive with labels but null figures.
function isLockedYoYRow(row: YoYRow): boolean {
  return row.pct_2025 == null && row.pct_2026 == null && row.delta_pts == null
}

function LockedYoYTrendCard({ row, onSelect }: { row: YoYRow; onSelect: () => void }) {
  const title = expandYoYLabel(row.concept)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-controls="trends-unlock-strip"
      aria-label={`${title}: figures are part of Premium. Show unlock options.`}
      className="rounded-xl border border-slate-700/50 border-l-4 border-l-slate-600/50 bg-brand-navy-2/40 p-5 text-left transition-colors duration-200 hover:border-slate-600/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 pr-3">
          <p className="text-sm font-medium text-slate-200 leading-tight">{title}</p>
          {row.metric_label && (
            <p className="text-xs text-slate-400 mt-0.5">{expandYoYLabel(row.metric_label)}</p>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <Lock aria-hidden="true" className="h-3.5 w-3.5" />
          <span aria-hidden="true" className="h-5 w-10 rounded bg-slate-500/40 blur-[3px]" />
        </span>
      </div>

      <div aria-hidden="true" className="flex items-end justify-between">
        <div className="flex items-end gap-3 blur-[3px]">
          <span className="h-6 w-12 rounded bg-slate-500/40" />
          <span className="h-6 w-12 rounded bg-primary/30" />
        </div>
        <div className="flex items-end gap-1 h-10 blur-[2px]">
          <span className="w-3 h-6 rounded-t bg-slate-600/50" />
          <span className="w-3 h-9 rounded-t bg-primary/40" />
        </div>
      </div>

      <div aria-hidden="true" className="mt-3 h-3 w-40 rounded bg-slate-600/40 blur-[2px]" />
    </button>
  )
}

// =============================================================================
// MAIN CLIENT
// =============================================================================

const WELCOME_TRIAL_SEEN_KEY = "cbiq_welcome_trial_seen"

type OwnSegment = Pick<Filters, "industry" | "region" | "size">

interface GapBriefSegments {
  hasResponse?: boolean
  segments?: { region_group: string | null; industry_group: string | null; size_band: string | null }
}

const gapBriefFetcher = (url: string) => fetch(url).then((r) => r.json())

// Match a stored segment value to a filter option label, tolerant of dash/space variants.
function matchOption(options: string[], value: string | null | undefined): string | null {
  if (!value) return null
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\s*-\s*/g, "-")
      .replace(/\s+/g, " ")
      .trim()
  return options.find((o) => norm(o) === norm(value)) ?? null
}

// =============================================================================
// SHARED BENCHMARK BUILDING BLOCKS
// Exported so the vendor dashboard's "Explore the Benchmark" tab renders the
// exact same components and data flow as corporate members see.
// =============================================================================

export type BenchmarkFilters = Filters
export { DEFAULT_FILTERS as DEFAULT_BENCHMARK_FILTERS }

export function isBenchmarkFiltered(filters: Filters): boolean {
  return (
    filters.industry !== null ||
    filters.region !== null ||
    filters.size !== null ||
    filters.assignee !== null ||
    filters.traveller !== null
  )
}

type SupabaseBrowserClient = ReturnType<typeof createClient>

export function useBenchmarkData(
  supabase: SupabaseBrowserClient,
  filters: Filters,
  { skipBreakdown = false, breakdownRpc = "get_premium_breakdown" }: { skipBreakdown?: boolean; breakdownRpc?: string } = {},
) {
  const [segmentSize, setSegmentSize] = useState<number | null>(null)
  const [mmi, setMmi] = useState<MmiRow | null>(null)
  const [pillars, setPillars] = useState<PillarRow[]>([])
  const [breakdown, setBreakdown] = useState<BreakdownRow[]>([])
  const [yoy, setYoy] = useState<YoYRow[]>([])
  const [yoyMarket, setYoyMarket] = useState<YoYRow[]>([])
  const [loadingYoYMarket, setLoadingYoYMarket] = useState(true)
  const [loadingMain, setLoadingMain] = useState(true)
  const [loadingYoY, setLoadingYoY] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const segmentParams = useMemo(
    () => ({
      p_year: filters.year,
      p_industry: filters.industry,
      p_region: filters.region,
      p_size: filters.size,
      p_assignee: filters.assignee,
      p_traveller: filters.traveller,
    }),
    [filters],
  )

  useEffect(() => {
    let cancelled = false
    async function run() {
      setLoadingMain(true)
      setError(null)
      const [sizeRes, mmiRes, pillarRes, breakdownRes] = await Promise.all([
        supabase.rpc("get_premium_segment_size", segmentParams),
        supabase.rpc("get_premium_mmi", segmentParams),
        supabase.rpc("get_premium_pillars", segmentParams),
        skipBreakdown
          ? Promise.resolve({ data: [] as BreakdownRow[], error: null })
          : supabase.rpc(breakdownRpc, segmentParams),
      ])
      if (cancelled) return

      const firstError = sizeRes.error || mmiRes.error || pillarRes.error || breakdownRes.error
      if (firstError) setError(firstError.message)

      setSegmentSize(typeof sizeRes.data === "number" ? sizeRes.data : (sizeRes.data ?? 0))
      const mmiData = Array.isArray(mmiRes.data) ? mmiRes.data[0] : mmiRes.data
      setMmi((mmiData as MmiRow) ?? null)
      setPillars(((pillarRes.data as PillarRow[]) ?? []).slice().sort((a, b) => a.sort_order - b.sort_order))
      setBreakdown((breakdownRes.data as BreakdownRow[]) ?? [])
      setLoadingMain(false)
    }
    run()
    return () => {
      cancelled = true
    }
  }, [supabase, segmentParams, skipBreakdown, breakdownRpc])

  // Trends respond ONLY to industry / region / size.
  useEffect(() => {
    let cancelled = false
    async function run() {
      setLoadingYoY(true)
      const { data, error } = await supabase.rpc("get_premium_yoy", {
        p_industry: filters.industry,
        p_region: filters.region,
        p_size: filters.size,
      })
      if (cancelled) return
      if (error) setError(error.message)
      setYoy(((data as YoYRow[]) ?? []).slice().sort((a, b) => a.sort_order - b.sort_order))
      setLoadingYoY(false)
    }
    run()
    return () => {
      cancelled = true
    }
  }, [supabase, filters.industry, filters.region, filters.size])

  // Market-wide trends (no filters): the default trend view and the small-base fallback.
  useEffect(() => {
    let cancelled = false
    async function run() {
      setLoadingYoYMarket(true)
      const { data, error } = await supabase.rpc("get_premium_yoy", {
        p_industry: null,
        p_region: null,
        p_size: null,
      })
      if (cancelled) return
      if (error) setError(error.message)
      setYoyMarket(((data as YoYRow[]) ?? []).slice().sort((a, b) => a.sort_order - b.sort_order))
      setLoadingYoYMarket(false)
    }
    run()
    return () => {
      cancelled = true
    }
  }, [supabase])

  // Group breakdown rows -> questions -> themed sections.
  // On the 2025 tab, only event-wave questions (q_code starting with "E") exist.
  const sections = useMemo(() => {
    const is2025 = filters.year === 2025
    const rows = is2025
      ? breakdown.filter((row) => (row.q_code ?? "").toUpperCase().startsWith("E"))
      : breakdown
    const byQ = new Map<string, GroupedQuestion>()
    for (const row of rows) {
      if (!byQ.has(row.q_code)) {
        byQ.set(row.q_code, {
          qCode: row.q_code,
          questionLabel: row.question_label,
          hrPillar: row.hr_pillar,
          segBaseN: row.seg_base_n,
          overallBaseN: row.overall_base_n,
          confidence: row.confidence,
          answers: [],
        })
      }
      byQ.get(row.q_code)!.answers.push({
        option: row.answer_option,
        segPct: row.seg_pct,
        overallPct: row.overall_pct,
        segN: row.seg_n,
      })
    }

    const themed = new Map<WorkforceTheme, GroupedQuestion[]>()
    for (const theme of THEME_ORDER) themed.set(theme, [])
    for (const q of byQ.values()) {
      // Questions whose theme is not a known section (e.g. the "Unclassified"
      // discard sentinel) are skipped entirely rather than mis-sectioned.
      const bucket = themed.get(themeForPillar(q.hrPillar) as WorkforceTheme)
      if (bucket) bucket.push(q)
    }

    // Assignment-volume questions (E14, E15) also appear in "Who took part" as
    // participation context, in addition to their pillar-derived section. They
    // are appended after the four Participation questions, in E14 then E15 order.
    const whoTookPart = themed.get("Who took part")
    if (whoTookPart) {
      for (const code of ["E14", "E15"]) {
        const q = byQ.get(code) ?? [...byQ.values()].find((x) => (x.qCode ?? "").toUpperCase() === code)
        if (q && !whoTookPart.includes(q)) whoTookPart.push(q)
      }
    }

    return THEME_ORDER.map((theme) => ({ sectionName: theme, questions: themed.get(theme)! }))
  }, [breakdown, filters.year])

  return {
    segmentSize,
    mmi,
    pillars,
    sections,
    yoy,
    yoyMarket,
    loadingMain,
    loadingYoY,
    loadingYoYMarket,
    error,
  }
}

export function BenchmarkFilterBar({
  filters,
  onFilterChange,
  onReset,
  segmentSize,
  loading,
  isFree = false,
  filtersOpen,
  onToggleFilters,
  onDownload,
  showingOwnSegment = false,
  showInfo = true,
}: {
  filters: Filters
  onFilterChange: (key: keyof Filters, raw: string) => void
  onReset: () => void
  segmentSize: number | null
  loading: boolean
  isFree?: boolean
  filtersOpen: boolean
  onToggleFilters: () => void
  onDownload?: () => void
  showingOwnSegment?: boolean
  showInfo?: boolean
}) {
  const isFiltered = isBenchmarkFiltered(filters)
  return (
    <div className="sticky top-2 z-20 rounded-2xl border border-slate-700/50 bg-brand-navy-2/95 backdrop-blur p-6 mb-12">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Filter className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold text-slate-100">Peer-segment filters</h2>
          {showInfo && <PremiumInfo id="filtersBar" />}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {isFree && (
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-600/60 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-primary/40 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              Filters are part of Premium
            </Link>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleFilters}
            aria-expanded={isFree ? false : filtersOpen}
            disabled={isFree}
            className="gap-2 border-primary/30 text-slate-200 hover:bg-primary/10"
          >
            {filtersOpen && !isFree ? "Hide filters" : "Compare my segment"}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${filtersOpen && !isFree ? "rotate-180" : ""}`} />
          </Button>
          <span className="text-sm text-slate-300 inline-flex items-center gap-2">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> : null}
            Based on{" "}
            <strong className="text-primary">{segmentSize !== null ? segmentSize.toLocaleString() : "—"}</strong>{" "}
            organizations
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onReset}
            disabled={!isFiltered}
            className="gap-2 border-primary/30 text-slate-200 hover:bg-primary/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filters
          </Button>
          {onDownload && (
            <Button
              size="sm"
              onClick={onDownload}
              disabled={isFree}
              className="gap-2 bg-primary text-brand-navy hover:bg-primary/90"
            >
              <Download className="h-3.5 w-3.5" />
              Download report
            </Button>
          )}
        </div>
      </div>

      {showingOwnSegment && (
        <p className="mb-4 text-xs text-slate-300 flex items-center gap-2 flex-wrap">
          <span>Showing your segment; reset to view the whole market.</span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            View whole market
          </button>
        </p>
      )}

      {filtersOpen && !isFree && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <FilterSelect
            label="Industry"
            value={filters.industry ?? "All"}
            options={INDUSTRY_OPTIONS}
            onChange={(v) => onFilterChange("industry", v)}
          />
          <FilterSelect
            label="Region"
            value={filters.region ?? "All"}
            options={REGION_OPTIONS}
            onChange={(v) => onFilterChange("region", v)}
          />
          <FilterSelect
            label="Company size"
            value={filters.size ?? "All"}
            options={SIZE_OPTIONS}
            onChange={(v) => onFilterChange("size", v)}
          />
          <FilterSelect
            label="Long-term & permanent"
            value={filters.assignee ?? "All"}
            options={ASSIGNEE_OPTIONS}
            onChange={(v) => onFilterChange("assignee", v)}
          />
          <FilterSelect
            label="Short-term & business travel"
            value={filters.traveller ?? "All"}
            options={TRAVELLER_OPTIONS}
            onChange={(v) => onFilterChange("traveller", v)}
          />
        </div>
      )}
    </div>
  )
}

export function MmiBlock({
  mmi,
  loading,
  isFiltered,
  showInfo = true,
}: {
  mmi: MmiRow | null
  loading: boolean
  isFiltered: boolean
  showInfo?: boolean
}) {
  const mmiResolved = mmi ? resolve(mmi.confidence, mmi.index_score, mmi.overall_index) : null
  const band = mmiResolved ? mmiBand(mmiResolved.value).name : ""
  const scoreComponents = mmi
    ? [
        { label: "Defined strategy", pct: mmi.defined_strategy },
        { label: "Aligned to business", pct: mmi.aligned },
        { label: "Future readiness", pct: mmi.future },
        { label: "Technology & AI maturity", pct: mmi.tech_ai_maturity },
      ]
    : []
  return (
    <div
      className={`rounded-2xl border-2 border-primary/60 bg-gradient-to-b from-brand-navy-2 to-brand-navy-2/70 px-8 py-10 md:px-10 md:py-12 shadow-[0_0_60px_-10px_rgb(var(--brand-teal-rgb)_/_0.4)] mb-16 transition-opacity ${
        loading ? "opacity-60" : "opacity-100"
      }`}
    >
      {mmi && mmiResolved ? (
        <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr_minmax(0,1.1fr)] items-center gap-6 lg:gap-8">
          <div className="flex justify-center">
            <CircularGauge
              value={mmiResolved.value}
              max={100}
              size={150}
              stroke={12}
              label={`${Math.round(mmiResolved.value)}`}
              sublabel="/100"
            />
          </div>

          <div className="text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 mb-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-[0.15em]">
                  Mobility Maturity Index
                </h2>
                {showInfo && <PremiumInfo id="mmiBlock" />}
              </div>
              <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                {band}
              </span>
              {mmi.confidence === "limited" && <LimitedChip base={mmi.base_n} />}
            </div>
            <p className="text-[11px] text-slate-500 mb-2">{bandScaleLabel}</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto lg:mx-0">
              Composite of strategy, alignment, future-readiness and technology & AI maturity.
            </p>
            <BaseLine base={mmi.base_n} className="mt-3" />
            {mmiResolved.isFallback && <FallbackNote className="mt-1" />}
            {/* "You vs market" — only when a segment filter is active and the
                segment index is shown (not a suppression fallback). Mirrors the
                pillar snapshot comparison chip. */}
            {isFiltered &&
              !mmiResolved.isFallback &&
              (() => {
                const marketIndex = Math.round(mmi.overall_index)
                const diffPts = Math.round(mmi.index_score - mmi.overall_index)
                const ahead = diffPts >= 2
                const behind = diffPts <= -2
                // Direction is carried by the icon; a single teal accent is used for
                // both above and below (never colour-coded). "In line" is neutral, no icon.
                const Icon = ahead ? TrendingUp : TrendingDown
                const tone = ahead || behind ? "text-primary" : "text-slate-400"
                return (
                  <div className="mt-3 inline-flex items-center gap-3 rounded-md bg-slate-800/40 px-3 py-1.5">
                    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${tone}`}>
                      {(ahead || behind) && <Icon className="h-4 w-4" aria-hidden="true" />}
                      {ahead ? `${Math.abs(diffPts)} pts above` : behind ? `${Math.abs(diffPts)} pts below` : "In line"}
                    </span>
                    <span className="text-xs text-slate-400">Market average: {marketIndex}/100</span>
                  </div>
                )
              })()}
          </div>

          <div className="lg:border-l lg:border-primary/15 lg:pl-8">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
              What makes up this score
            </p>
            <div className="space-y-2.5">
              {scoreComponents.map((c) => (
                <div key={c.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{c.label}</span>
                    <span className="text-slate-200 font-medium">{Math.round(c.pct)}%</span>
                  </div>
                  <div className="h-1.5 bg-[#1a3344] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${Math.min(Math.max(c.pct, 0), 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center py-10 text-slate-400 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Loading index…
        </div>
      )}
    </div>
  )
}

export function YoYTrendsSection({
  trendScope,
  onScopeChange,
  yoy,
  yoyMarket,
  loadingYoY,
  loadingYoYMarket,
  isFree = false,
  unlockRef,
  onLockedSelect,
  className = "mb-8",
  showInfo = true,
}: {
  trendScope: "market" | "segment"
  onScopeChange: (scope: "market" | "segment") => void
  yoy: YoYRow[]
  yoyMarket: YoYRow[]
  loadingYoY: boolean
  loadingYoYMarket: boolean
  isFree?: boolean
  unlockRef?: React.Ref<HTMLDivElement>
  onLockedSelect?: () => void
  className?: string
  showInfo?: boolean
}) {
  return (
    <div className={className}>
      <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-700/60">
        <TrendingUp className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-bold text-slate-100">Year-on-year trends (2025 → 2026)</h2>
        {showInfo && <PremiumInfo id="yoyTrends" />}
        {(trendScope === "market" ? loadingYoYMarket : loadingYoY) && (
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        )}
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div
          role="radiogroup"
          aria-label="Trend scope"
          className="inline-flex rounded-xl border border-primary/30 bg-brand-navy-2/80 p-1 gap-1"
        >
          {(
            [
              ["market", "Whole market"],
              ["segment", "My segment"],
            ] as const
          ).map(([value, label]) => {
            const active = (isFree ? "market" : trendScope) === value
            const lockedOption = isFree && value === "segment"
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isFree}
                onClick={() => onScopeChange(value)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                  active
                    ? `bg-primary text-brand-navy ${isFree ? "opacity-70" : "shadow-[0_0_20px_-6px_rgb(var(--brand-teal-rgb)_/_0.6)]"}`
                    : isFree
                      ? "text-slate-500"
                      : "text-slate-300 hover:text-slate-100 hover:bg-primary/10"
                }`}
              >
                {label}
                {lockedOption && (
                  <>
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">(locked)</span>
                  </>
                )}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-slate-500">
          {isFree || trendScope === "market"
            ? "Showing the whole market; dashboard filters are not applied."
            : "Trends reflect Industry, Region and Company size filters only."}
        </p>
      </div>

      {(() => {
        const isMarket = isFree || trendScope === "market"
        const rows = isMarket ? yoyMarket : yoy
        const loading = isMarket ? loadingYoYMarket : loadingYoY
        if (isFree) {
          const realRows = yoyMarket.filter((row) => !isLockedYoYRow(row)).slice(0, 2)
          const lockedRows = yoyMarket.filter(isLockedYoYRow)
          return (
            <div className="flex flex-col gap-4">
              {realRows.length + lockedRows.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {realRows.map((row, idx) => (
                    <YoYTrendCard key={`${row.concept}-${idx}`} row={row} />
                  ))}
                  {lockedRows.map((row, idx) => (
                    <LockedYoYTrendCard
                      key={`locked-${row.concept}-${row.metric_label}-${idx}`}
                      row={row}
                      onSelect={onLockedSelect ?? (() => {})}
                    />
                  ))}
                </div>
              )}
              <div
                ref={unlockRef}
                id="trends-unlock-strip"
                tabIndex={-1}
                className="flex flex-col gap-3 rounded-xl border border-slate-700/50 bg-slate-900/40 px-5 py-4 outline-none transition-shadow focus:ring-2 focus:ring-primary/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="flex items-center gap-2 text-sm text-slate-300 leading-relaxed text-pretty">
                  <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                  {UNLOCK_LINE}
                </p>
                <Button asChild size="sm" className="shrink-0">
                  <Link href={UNLOCK_HREF}>Unlock full access</Link>
                </Button>
              </div>
            </div>
          )
        }
        if (rows.length === 0) {
          return (
            <div className="rounded-xl border border-primary/15 bg-brand-navy-2/40 p-8 text-center text-slate-400">
              {loading ? "Loading year-on-year trends…" : "No trend data for this selection."}
            </div>
          )
        }
        const marketByKey = new Map(yoyMarket.map((r) => [`${r.concept}|${r.metric_label}`, r]))
        const smallBaseNote =
          "Shown for the whole market \u2014 your segment is too small in the 2025 wave for a reliable trend."
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((row, idx) => {
              const key = `${row.concept}-${idx}`
              const tooSmall =
                !isMarket && (row.base_2025 < YOY_MIN_SEGMENT_BASE || row.base_2026 < YOY_MIN_SEGMENT_BASE)
              if (!tooSmall) return <YoYTrendCard key={key} row={row} />
              const marketRow = marketByKey.get(`${row.concept}|${row.metric_label}`) ?? {
                ...row,
                pct_2025: row.ov_pct_2025,
                pct_2026: row.ov_pct_2026,
                delta_pts: Math.round((row.ov_pct_2026 - row.ov_pct_2025) * 10) / 10,
                confidence: "robust" as Confidence,
              }
              return <YoYTrendCard key={key} row={marketRow} note={smallBaseNote} />
            })}
          </div>
        )
      })()}
    </div>
  )
}

export type BenchmarkSection = { sectionName: WorkforceTheme; questions: GroupedQuestion[] }

export function DetailedBreakdowns({
  sections,
  loading,
  isFiltered,
  focusedSection,
  onFocusedSectionChange,
  lockedContent,
  showInfo = true,
}: {
  sections: BenchmarkSection[]
  loading: boolean
  isFiltered: boolean
  focusedSection: string | null
  onFocusedSectionChange: (section: string | null) => void
  lockedContent?: React.ReactNode
  showInfo?: boolean
}) {
  const topRef = useRef<HTMLDivElement | null>(null)
  // Scroll into view only when the focused pillar changes (entering focus or
  // switching pills); mounting with an existing focus or filter changes do not scroll.
  const prevFocused = useRef(focusedSection)
  useEffect(() => {
    if (prevFocused.current === focusedSection) return
    prevFocused.current = focusedSection
    if (focusedSection !== null) {
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [focusedSection])

  return (
    <div className={`space-y-5 mb-16 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
      <div
        ref={topRef}
        className="flex items-center justify-between mb-3 pb-3 border-b border-slate-700/60 scroll-mt-24"
      >
        <h2 className="text-xl font-bold text-slate-100">Detailed breakdowns</h2>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
      </div>
      {(() => {
        if (lockedContent) return lockedContent

        const nonEmpty = sections.filter((s) => s.questions.length > 0)

        if (!loading && nonEmpty.length === 0) {
          return (
            <div className="rounded-xl border border-primary/15 bg-brand-navy-2/40 p-8 text-center text-slate-400">
              No breakdown data for this selection.
            </div>
          )
        }

        // OVERVIEW — responsive grid of pillar cards (3/2/1 columns), read as
        // a navigable index into each topic's benchmarks.
        if (focusedSection === null) {
          return (
            <div>
              <div className="mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-slate-100">Explore the benchmark</h3>
                  {showInfo && <PremiumInfo id="themeOverview" />}
                </div>
                <p className="text-sm text-slate-400">Select a topic to see how your peers responded.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {nonEmpty.map(({ sectionName, questions }) => {
                  const findings = countSegmentFindings(questions, isFiltered)
                  return (
                    <button
                      key={sectionName}
                      type="button"
                      onClick={() => onFocusedSectionChange(sectionName)}
                      className="group relative flex flex-col gap-2 overflow-hidden rounded-xl border border-slate-700/50 bg-brand-navy-2/40 p-5 pr-10 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-teal)]/50 hover:bg-brand-navy-2/70 hover:shadow-[0_4px_20px_rgb(var(--brand-teal-rgb)_/_0.08)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-teal)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-2"
                    >
                      {/* Top accent strip: teal at 40%, full opacity on hover. */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-0.5 bg-[var(--brand-teal)]/40 transition-opacity duration-200 group-hover:opacity-100 opacity-40"
                      />
                      {/* Right-edge chevron affordance. */}
                      <ChevronRight
                        aria-hidden="true"
                        className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--brand-teal)]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {(() => {
                          const Icon = FLAGSHIP_STATS[sectionName as WorkforceTheme]?.icon
                          return Icon ? <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-500" /> : null
                        })()}
                        <h3 className="text-base font-semibold text-slate-200 text-pretty">{themeLabel(sectionName)}</h3>
                        {sectionName === NEW_SECTION_NAME && <NewPill />}
                      </div>
                      <p className="text-sm text-slate-400">
                        {questions.length} benchmark {questions.length === 1 ? "question" : "questions"}
                      </p>
                      {(() => {
                        const stat = FLAGSHIP_STATS[sectionName as WorkforceTheme]?.compute(questions) ?? null
                        return stat ? <p className="text-xs text-slate-400 leading-relaxed text-pretty">{stat}</p> : null
                      })()}
                      {isFiltered && findings > 0 && (
                        <p className="text-xs font-medium text-primary">
                          {findings} segment finding{findings === 1 ? "" : "s"}
                        </p>
                      )}
                      <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-teal)]/80 transition-opacity duration-200 group-hover:opacity-100">
                        View benchmarks
                        <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        }

        // FOCUS — single pillar, full width, with back button + pill bar.
        const focused = nonEmpty.find((s) => s.sectionName === focusedSection)
        return (
          <div>
            <div className="mb-5">
              <button
                type="button"
                onClick={() => onFocusedSectionChange(null)}
                className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition-colors hover:text-slate-200 mb-3 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                All sections
              </button>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <h3 className="text-lg font-semibold text-slate-100 text-pretty">{themeLabel(focusedSection)}</h3>
                {focusedSection === NEW_SECTION_NAME && <NewPill />}
              </div>
              {focusedSection === NEW_SECTION_NAME && <p className="text-sm text-slate-400 mb-3">{NEW_SECTION_CAPTION}</p>}
              <div className="flex gap-2 overflow-x-auto pb-2">
                {nonEmpty.map(({ sectionName }) => {
                  const active = sectionName === focusedSection
                  return (
                    <button
                      key={sectionName}
                      type="button"
                      onClick={() => onFocusedSectionChange(sectionName)}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-slate-700/50 bg-brand-navy-2/40 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                      }`}
                    >
                      {themeLabel(sectionName)}
                    </button>
                  )
                })}
              </div>
            </div>
            {focused ? (
              <BreakdownSection questions={focused.questions} isFiltered={isFiltered} />
            ) : (
              <div className="rounded-xl border border-primary/15 bg-brand-navy-2/40 p-8 text-center text-slate-400">
                No data for this section in the current selection.
              </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}

export function PremiumDashboardClient({
  isFreeTier,
  flagshipStats = {},
  surveyCompleted = false,
}: { isFreeTier?: boolean; flagshipStats?: Record<string, PublicFlagshipStat>; surveyCompleted?: boolean } = {}) {
  const supabase = useMemo(() => createClient(), [])
  const { tier, loading: authLoading } = useAuth()
  // Community and Overview are Corporate Premium only: vendor members never fetch or see them.
  // The server page already redirects vendors away, so a missing client-side tier
  // (lookup failed or still settling after sign-in) must not demote a corporate member.
  const isCorporate = tier !== "vendor"

  // Tabs: client state mirrored to ?tab= so emails and links can open a specific view.
  // Corporate members land on Overview; vendor members keep landing on Your Score.
  const defaultTab: DashboardTab = isCorporate ? "overview" : "score"
  const [tabChoice, setTabChoice] = useState<DashboardTab | null>(null)
  const activeTab: DashboardTab =
    tabChoice === "overview" && !isCorporate ? "score" : (tabChoice ?? defaultTab)
  const tabsReady = !authLoading
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab")
    if (t === "overview" || t === "score" || t === "trends" || t === "explore" || t === "community") setTabChoice(t)
  }, [])
  const selectTab = useCallback(
    (t: DashboardTab) => {
      setTabChoice(t)
      const url = new URL(window.location.href)
      if (t === defaultTab) url.searchParams.delete("tab")
      else url.searchParams.set("tab", t)
      window.history.replaceState(null, "", url.toString())
    },
    [defaultTab],
  )
  const [askRequest, setAskRequest] = useState<{ id: number; question: string } | null>(null)
  const [overviewChatHost, setOverviewChatHost] = useState<HTMLDivElement | null>(null)
  const [freeUnlockOpen, setFreeUnlockOpen] = useState<string | null>(null)
  const {
    data: mySummary,
    error: mySummaryError,
    isLoading: loadingMySummary,
    mutate: refreshMySummary,
  } = useSWR<MySummary | null>(
    "rpc:get_my_summary",
    async () => {
      const { data, error } = await supabase.rpc("get_my_summary")
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      return (row as MySummary | undefined) ?? null
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  )
  // Without a summary row the page falls back to the original single-view layout.
  // Server tier is authoritative; the summary shape (no peer group, market present) is the fallback signal.
  const isFree =
    isFreeTier ?? (mySummary != null && mySummary.peer_label == null && mySummary.market_score != null)
  const summaryUnavailable = !loadingMySummary && (Boolean(mySummaryError) || !mySummary)
  const showTabs = !summaryUnavailable
  const showScore = showTabs && tabsReady && activeTab === "score"
  const showOverview = showTabs && tabsReady && isCorporate && activeTab === "overview"
  const showTrends = !showTabs || activeTab === "trends"
  const showExplore = !showTabs || activeTab === "explore"

  // A question typed on /pulse/answer arrives through sessionStorage and is asked once,
  // into the Overview chat when it is available, otherwise into the Ask CBIQ drawer.
  const pendingAskHandled = useRef(false)
  useEffect(() => {
    if (pendingAskHandled.current || !tabsReady || loadingMySummary) return
    const overviewAvailable = isCorporate && showTabs
    if (overviewAvailable && activeTab !== "overview") {
      if (hasPendingAsk()) selectTab("overview")
      else pendingAskHandled.current = true
      return
    }
    if (overviewAvailable && !overviewChatHost) return
    pendingAskHandled.current = true
    const question = takePendingAsk()
    if (question) setAskRequest((prev) => ({ id: (prev?.id ?? 0) + 1, question }))
  }, [tabsReady, loadingMySummary, isCorporate, showTabs, activeTab, overviewChatHost, selectTab])

  const { data: pulseBoard, mutate: mutatePulseBoard } = useSWR<PulseBoard | null>(
    isCorporate ? "rpc:get_pulse_board" : null,
    async () => {
      const { data, error } = await supabase.rpc("get_pulse_board")
      if (error) throw error
      return (data as PulseBoard | null) ?? null
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  )
  const communityAvailable = isCorporate && pulseBoard?.ok === true
  const visibleTabs = DASHBOARD_TABS.filter(
    (t) => (t.id !== "community" || communityAvailable) && (t.id !== "overview" || isCorporate),
  )
  const showCommunity = showTabs && communityAvailable && activeTab === "community"
  // A ?tab=community link for someone without Community falls back to the landing tab
  // once the board has resolved, instead of an empty view.
  const communityResolved = !isCorporate || pulseBoard !== undefined
  useEffect(() => {
    if (activeTab === "community" && communityResolved && !communityAvailable) selectTab(defaultTab)
  }, [activeTab, communityResolved, communityAvailable, selectTab, defaultTab])

  // Opening Community with the ask form ready: from Ask CBIQ (with a draft), the Overview
  // strip, or an emailed ?tab=community&compose=1 link.
  const [compose, setCompose] = useState<ComposeRequest | null>(null)
  const [communityFocus, setCommunityFocus] = useState<CommunityFocus | null>(null)
  const openCompose = useCallback(
    (draft?: PeerQuestionDraft) => {
      setCommunityFocus(null)
      setCompose((prev) => ({ id: (prev?.id ?? 0) + 1, draft }))
      selectTab("community")
    },
    [selectTab],
  )
  // Opening Community to read: the Live questions list, or one question's card.
  const openLiveQuestion = useCallback(
    (questionId?: string) => {
      setCompose(null)
      setCommunityFocus((prev) => ({ id: (prev?.id ?? 0) + 1, questionId }))
      selectTab("community")
    },
    [selectTab],
  )
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("tab") !== "community") return
    if (params.get("compose") === "1") {
      setCompose({ id: 1 })
      const url = new URL(window.location.href)
      url.searchParams.delete("compose")
      window.history.replaceState(null, "", url.toString())
    } else {
      setCommunityFocus({ id: 1 })
    }
  }, [])
  const peerHandoff = useMemo(
    () => (communityAvailable ? { canSubmit: pulseBoard?.can_submit === true, onAsk: openCompose } : null),
    [communityAvailable, pulseBoard?.can_submit, openCompose],
  )

  const askCbiqRef = useRef<HTMLDivElement | null>(null)
  const exploreTargets: ExploreTarget[] = [
    "trends",
    "explore",
    "ask",
    ...(communityAvailable ? (["community"] as const) : []),
  ]
  const handleExplore = useCallback(
    (target: ExploreTarget) => {
      if (target === "ask") {
        // AskCbiq owns its open state, so open it through its own trigger button.
        askCbiqRef.current?.querySelector("button")?.click()
        return
      }
      selectTab(target)
      window.scrollTo({ top: 0, behavior: "smooth" })
    },
    [selectTab],
  )

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)

  // One-time welcome strip for ?welcome=trial, read on first render only and
  // suppressed for the rest of the browser session once shown.
  const searchParams = useSearchParams()
  const [welcomeRequested] = useState(() => searchParams.get("welcome") === "trial")
  const [welcomeVisible, setWelcomeVisible] = useState(false)
  useEffect(() => {
    if (!welcomeRequested) return
    try {
      if (sessionStorage.getItem(WELCOME_TRIAL_SEEN_KEY)) return
      sessionStorage.setItem(WELCOME_TRIAL_SEEN_KEY, "1")
    } catch {
      // sessionStorage unavailable: still show once for this page view
    }
    setWelcomeVisible(true)
  }, [welcomeRequested])

  // Pre-fill peer filters from the user's own segment. Same SWR key as the gap
  // panel, so this shares its single /api/gap-brief request.
  const { data: gapBrief } = useSWR<GapBriefSegments>(GAP_BRIEF_URL, gapBriefFetcher, {
    revalidateOnFocus: false,
  })
  const [ownSegment, setOwnSegment] = useState<OwnSegment | null>(null)
  const [prefillResolved, setPrefillResolved] = useState(false)
  if (!prefillResolved && gapBrief !== undefined) {
    setPrefillResolved(true)
    const seg = gapBrief.hasResponse ? gapBrief.segments : undefined
    const own: OwnSegment = {
      industry: matchOption(INDUSTRY_OPTIONS, seg?.industry_group),
      region: matchOption(REGION_OPTIONS, seg?.region_group),
      size: matchOption(SIZE_OPTIONS, seg?.size_band),
    }
    const untouched = filters.industry === null && filters.region === null && filters.size === null
    if (!isFree && untouched && (own.industry || own.region || own.size)) {
      setOwnSegment(own)
      setFilters((prev) => ({ ...prev, ...own }))
    }
  }
  const showingOwnSegment =
    ownSegment !== null &&
    filters.industry === ownSegment.industry &&
    filters.region === ownSegment.region &&
    filters.size === ownSegment.size

  const {
    segmentSize,
    mmi,
    pillars,
    sections,
    yoy,
    yoyMarket,
    loadingMain,
    loadingYoY,
    loadingYoYMarket,
    error,
  } = useBenchmarkData(supabase, filters, { skipBreakdown: isFree })
  const [trendScope, setTrendScope] = useState<"market" | "segment">("market")

  // null = overview grid; a section name = focused single-pillar view.
  const [focusedSection, setFocusedSection] = useState<string | null>(null)
  const trendsUnlockRef = useRef<HTMLDivElement | null>(null)
  const focusTrendsUnlock = useCallback(() => {
    const strip = trendsUnlockRef.current
    if (!strip) return
    strip.scrollIntoView({ behavior: "smooth", block: "nearest" })
    strip.focus({ preventScroll: true })
  }, [])

  // Peer-segment filters are collapsed by default so the market summary reads
  // first; expanding reveals the same controls (RPC flow is unchanged either way).
  const [filtersOpen, setFiltersOpen] = useState(false)

  const handleFilterChange = useCallback((key: keyof Filters, raw: string) => {
    setFilters((prev) => ({
      ...prev,
      [key]: key === "year" ? Number(raw) : raw === "All" ? null : raw,
    }))
  }, [])

  // Year is driven by the tab control — preserve the active year on reset.
  const resetFilters = useCallback(
    () => setFilters((prev) => ({ ...DEFAULT_FILTERS, year: prev.year })),
    [],
  )

  const setYear = useCallback((y: number) => setFilters((prev) => ({ ...prev, year: y })), [])

  const isFiltered = isBenchmarkFiltered(filters)

  // BLOCK 1/2 derived values
  const remoteRegex = /international remote|remote work/i
  const primaryPillars = pillars.filter((p) => !remoteRegex.test(`${p.pillar} ${p.short_name}`))
  const remotePillar = pillars.find((p) => remoteRegex.test(`${p.pillar} ${p.short_name}`))

  // Visual emphasis: pick the two "notable" pillars so they stand out and the rest
  // recede. Derived entirely from values already in state — no data fetching.
  //  - Filtered: the two largest |seg − overall| gaps (>= 3 pts), ahead or behind.
  //  - Unfiltered: the highest and lowest seg_pct, but only when the spread is
  //    meaningful (>= 3 pts) so near-identical scores aren't falsely highlighted.
  // Suppressed pillars are never notable. Accent maps to existing semantic colours:
  // emerald = ahead, amber = behind, primary (brand teal) = neutral/attention.
  const MIN_NOTABLE_PTS = 3
  const pillarEmphasis = useMemo(() => {
    const map = new Map<string, "emerald" | "amber" | "primary">()
    const candidates = primaryPillars.filter((p) => p.confidence !== "suppressed")
    if (isFiltered) {
      candidates
        .map((p) => ({ p, gap: Math.round((p.seg_pct - p.overall_pct) * 100) }))
        .filter((x) => Math.abs(x.gap) >= MIN_NOTABLE_PTS)
        .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
        .slice(0, 2)
        .forEach(({ p, gap }) => {
          const accent = !isDirectionalPillar(p) ? "primary" : gap >= 0 ? "emerald" : "amber"
          map.set(p.pillar, accent)
        })
    } else if (candidates.length >= 2) {
      const sorted = [...candidates].sort((a, b) => b.seg_pct - a.seg_pct)
      const highest = sorted[0]
      const lowest = sorted[sorted.length - 1]
      const spread = Math.round((highest.seg_pct - lowest.seg_pct) * 100)
      if (spread >= MIN_NOTABLE_PTS) {
        map.set(highest.pillar, "primary")
        map.set(lowest.pillar, "primary")
      }
    }
    return map
  }, [primaryPillars, isFiltered])

  // One-line "you vs market" narrative across the five primary pillars. Derived
  // entirely from pillar values already in state — meaningful only when a segment
  // filter is active, and skips any pillar whose segment value is suppressed.
  // Render a list of pillar names as emphasised inline spans, joined naturally
  // with commas and "and". Emphasis is identical for above and below pillars —
  // direction is stated by the surrounding sentence, never by colour.
  // Presentation only — does not affect the computation.
  const colorNames = (names: string[], toneClass: string) =>
    names.map((name, i) => (
      <span key={name}>
        <span className={`font-semibold ${toneClass}`}>{name}</span>
        {i < names.length - 2 ? ", " : i === names.length - 2 ? " and " : ""}
      </span>
    ))
  const aheadPillars = primaryPillars
    .filter((p) => !resolve(p.confidence, p.seg_pct, p.overall_pct).isFallback)
    .filter(isDirectionalPillar)
    .filter((p) => Math.round((p.seg_pct - p.overall_pct) * 100) >= 2)
    .map((p) => p.short_name)
  const behindPillars = primaryPillars
    .filter((p) => !resolve(p.confidence, p.seg_pct, p.overall_pct).isFallback)
    .filter(isDirectionalPillar)
    .filter((p) => Math.round((p.seg_pct - p.overall_pct) * 100) <= -2)
    .map((p) => p.short_name)
  let pillarNarrative: React.ReactNode
  if (aheadPillars.length > 0 && behindPillars.length > 0) {
    pillarNarrative = (
      <>
        Compared with the market, your selected segment sits above on{" "}
        {colorNames(aheadPillars, "text-slate-200")} and below on {colorNames(behindPillars, "text-slate-200")}. Both
        may be worth a closer look.
      </>
    )
  } else if (aheadPillars.length > 0) {
    pillarNarrative = (
      <>
        Your selected segment sits above the market, most notably on{" "}
        {colorNames(aheadPillars, "text-slate-200")}, and broadly in line elsewhere.
      </>
    )
  } else if (behindPillars.length > 0) {
    pillarNarrative = (
      <>
        Your selected segment sits below the market on{" "}
        {colorNames(behindPillars, "text-slate-200")}, which may be worth a closer look, and is broadly in line
        elsewhere.
      </>
    )
  } else {
    pillarNarrative = "Your selected segment is broadly in line with the market across all pillars."
  }

  // Market-only observational read shown when NO segment filter is active.
  // Purely descriptive of the benchmark itself — no "you", no ahead/behind,
  // no seg_pct comparison. Built from values already in state.
  const rankablePillars = primaryPillars
    .filter((p) => !resolve(p.confidence, p.seg_pct, p.overall_pct).isFallback)
    .slice()
    .sort((a, b) => b.overall_pct - a.overall_pct)
  const topPillar = rankablePillars[0]
  const bottomPillar = rankablePillars[rankablePillars.length - 1]
  const marketRead = mmi ? (
    <>
      Across the benchmark, Global Mobility maturity sits in the {mmiBand(Math.round(mmi.overall_index)).name} band (
      {Math.round(mmi.overall_index)}/100).
      {rankablePillars.length >= 2 && (
        <>
          {" "}
          The market scores highest on{" "}
          <span className="font-medium text-slate-100">{topPillar.short_name}</span> and lowest on{" "}
          <span className="font-medium text-slate-100">{bottomPillar.short_name}</span>.
        </>
      )}
    </>
  ) : null

  // 2025 is a lighter event-wave view: no MMI, no remote tile, no YoY.
  const is2025 = filters.year === 2025

  // Free tier never fetches breakdown rows: theme titles and public headline
  // figures stay visible as static rows, and each row opens an unlock strip.
  const freeBreakdownRows = () => {
    const freeRows = [
        ...THEME_ORDER.filter((theme) => FLAGSHIP_STATS[theme]).map((theme) => {
          const parts = publicFlagshipParts(flagshipStats[theme])
          return {
            key: theme,
            title: themeLabel(theme),
            subtitle: parts ? `${parts.pct}% ${parts.phrase}` : null,
            inside: exploreTeaser(theme),
            Icon: FLAGSHIP_STATS[theme]?.icon,
            isNew: theme === NEW_SECTION_NAME,
          }
        }),
        {
          key: "__question-level-benchmarks",
          title: "Question-level benchmarks",
          subtitle:
            "All 60+ datasets, filterable by region, industry, company size, and assignee population.",
          inside: null,
          Icon: undefined,
          isNew: false,
        },
      ]
      return (
        <ul className="divide-y divide-slate-700/50 overflow-hidden rounded-xl border border-slate-700/50 bg-brand-navy-2/40">
          {freeRows.map(({ key, title, subtitle, inside, Icon, isNew }) => {
            const open = freeUnlockOpen === key
            const stripId = `free-unlock-${key}`
            return (
              <li key={key}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={stripId}
                  onClick={() => setFreeUnlockOpen(open ? null : key)}
                  className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
                >
                  {Icon ? (
                    <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-500" />
                  ) : (
                    <Lock aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-500" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-slate-200 text-pretty">{title}</span>
                      {isNew && <NewPill />}
                    </span>
                    {subtitle && (
                      <span className="text-xs text-slate-400 leading-relaxed text-pretty">{subtitle}</span>
                    )}
                    {inside && (
                      <span className="text-xs text-slate-500 leading-relaxed text-pretty">{inside}</span>
                    )}
                  </span>
                  <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-400">
                    <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                    Locked
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                {open && (
                  <div
                    id={stripId}
                    className="flex flex-col gap-3 border-t border-slate-700/50 bg-slate-900/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="max-w-2xl text-sm text-slate-300 leading-relaxed text-pretty">
                      {`The question-by-question findings behind this number are part of Premium. ${UNLOCK_LINE}`}
                    </p>
                    <Button asChild size="sm" className="shrink-0">
                      <Link href={UNLOCK_HREF}>Unlock full access</Link>
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )
  }

  return (
    <div className="min-h-screen bg-brand-navy relative">
      {/* Premium Dark Gradient Mesh Background - Same as homepage hero */}
      <div className="fixed inset-0 bg-brand-navy -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgb(var(--brand-teal-deep-rgb)_/_0.4),transparent)] -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_60%_40%_at_80%_60%,rgb(var(--brand-teal-deep-rgb)_/_0.15),transparent)] -z-10" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_50%_30%_at_10%_80%,rgb(var(--brand-teal-deep-rgb)_/_0.1),transparent)] -z-10" />

      <GlobalNav />

      {welcomeVisible && (
        <div role="status" className="border-b border-primary/30 bg-primary/10">
          <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-start gap-4">
            <p className="flex-1 text-sm text-slate-100 leading-relaxed text-pretty">
              <strong className="font-semibold text-primary">Welcome to CBIQ Premium.</strong>{" "}
              {"This dashboard includes your own program’s position wherever we hold your verified answers; start with Your Gaps, Explained below."}
            </p>
            <button
              type="button"
              onClick={() => setWelcomeVisible(false)}
              className="shrink-0 rounded-md p-1 text-slate-300 hover:text-slate-100 hover:bg-primary/20 transition-colors"
              aria-label="Dismiss welcome message"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <TrialBanner />

      <main className={`max-w-[1400px] mx-auto px-6 ${showOverview ? "pt-4 pb-6" : "py-10"}`}>
        {/* Header */}
        <div className={showOverview ? "mb-3" : "mb-8"}>
          <h1
            className={`font-bold text-slate-100 ${
              showOverview ? "text-[22px] leading-tight" : "text-2xl lg:text-3xl"
            }`}
          >
            Global Workforce Intelligence<span className="text-primary">™</span>
          </h1>
        </div>

        {/* ============================ DASHBOARD TABS ============================ */}
        {showTabs && (
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <DashboardTabBar
              tabs={visibleTabs}
              activeTab={activeTab}
              onSelect={selectTab}
              ariaLabel="Dashboard view"
              tabIdPrefix="dashboard-tab-"
              className="flex-1"
            />
            <div className="pb-1.5" ref={askCbiqRef}>
              <AskCbiq
                starterQuestions={CORPORATE_STARTER_QUESTIONS}
                forbiddenMessage={null}
                limited={isFree}
                customAnalysis
                initialQuestion={searchParams.get("ask")?.slice(0, 500) || undefined}
                askRequest={askRequest}
                peerHandoff={peerHandoff}
                hideTrigger={showOverview}
                inline={
                  showOverview
                    ? {
                        host: overviewChatHost,
                        examples: OVERVIEW_ASK_EXAMPLES,
                        starters: OVERVIEW_STARTER_QUESTIONS,
            starterIcons: OVERVIEW_STARTER_ICONS,
                        variant: "hero",
                      }
                    : null
                }
              />
            </div>
          </div>
        )}

        {/* ============================ OVERVIEW ============================ */}
        {showOverview && (
          <div role="tabpanel" aria-labelledby="dashboard-tab-overview">
            <OverviewPanel
              board={pulseBoard}
              communityAvailable={communityAvailable}
              supabase={supabase}
              mutateBoard={mutatePulseBoard}
              summary={mySummary ?? null}
              summaryLoading={loadingMySummary}
              surveyCompleted={surveyCompleted}
              chatHostRef={setOverviewChatHost}
              onSelectTab={selectTab}
              onCompose={() => openCompose()}
              onOpenQuestion={openLiveQuestion}
            />
          </div>
        )}

        {/* ============================ YOUR SCORE ============================ */}
        {showScore && (
          <div role="tabpanel" aria-labelledby="dashboard-tab-score">
            <YourScorePanel
              summary={mySummary ?? null}
              loading={loadingMySummary}
              onRefresh={() => refreshMySummary()}
              isFree={isFree}
              surveyCompleted={surveyCompleted}
              exploreTargets={exploreTargets}
              onExplore={handleExplore}
            />
          </div>
        )}

        {showCommunity && pulseBoard && (
          <div role="tabpanel" aria-labelledby="dashboard-tab-community">
            <CommunityPanel
              board={pulseBoard}
              supabase={supabase}
              mutate={mutatePulseBoard}
              compose={compose}
              focus={communityFocus}
            />
          </div>
        )}

        {/* ================= CBIQ INSIGHTS: YOUR GAPS, EXPLAINED (fallback layout) ================= */}
        {!showTabs && <GapAnalysisPanel locked={isFree} surveyCompleted={surveyCompleted} />}

        {showExplore && (
        <>
        {/* ============================ YEAR TABS ============================ */}
        <div className="mb-6">
          <div
            role="tablist"
            aria-label="Survey year"
            className="inline-flex rounded-xl border border-primary/30 bg-brand-navy-2/80 p-1 gap-1"
          >
            {[2026, 2025].map((y) => {
              const active = filters.year === y
              return (
                <button
                  key={y}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setYear(y)}
                  className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    active
                      ? "bg-primary text-brand-navy shadow-[0_0_20px_-6px_rgb(var(--brand-teal-rgb)_/_0.6)]"
                      : "text-slate-300 hover:text-slate-100 hover:bg-primary/10"
                  }`}
                >
                  {y}
                </button>
              )
            })}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 mb-6">
            <p className="text-red-400 text-sm">Error loading data: {error}</p>
          </div>
        )}

        {/* ============================ FILTER BAR (sticky) ============================ */}
        <BenchmarkFilterBar
          filters={filters}
          onFilterChange={handleFilterChange}
          onReset={resetFilters}
          segmentSize={segmentSize}
          loading={loadingMain}
          isFree={isFree}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((o) => !o)}
          onDownload={() => {
            const params = new URLSearchParams()
            params.set("year", String(filters.year))
            if (filters.industry) params.set("industry", filters.industry)
            if (filters.region) params.set("region", filters.region)
            if (filters.size) params.set("size", filters.size)
            if (filters.assignee) params.set("assignee", filters.assignee)
            if (filters.traveller) params.set("traveller", filters.traveller)
            window.open(`/premium-report?${params.toString()}`, "_blank", "noopener,noreferrer")
          }}
          showingOwnSegment={showingOwnSegment}
        />

        {/* ===================== START HERE          )}
        </div>

        {/* ===================== START HERE ��� plain-language market summary ===================== */}
        {!is2025 && marketRead && <WhatThisMeans eyebrow="Start here" eyebrowAside={<PremiumInfo id="startHere" />}>{marketRead}</WhatThisMeans>}

        {/* 2025 event-wave explainer banner */}
        {is2025 && (
          <div className="rounded-xl border border-slate-700/50 bg-brand-navy-2/40 px-5 py-4 mb-12">
            <p className="text-sm text-slate-400 leading-relaxed">
              2025 shows the new-focus areas captured at GME events — strategy and remote-work detail
              arrived in the 2026 wave. Use the 2026 tab for the full benchmark and year-on-year trends.
            </p>
          </div>
        )}

        {/* ============================ BLOCK 1 — MMI ============================ */}
        {!is2025 && <MmiBlock mmi={mmi} loading={loadingMain} isFiltered={isFiltered} />}

        {/* ============================ BLOCK 2        </div>
        )}

        {/* ============================ BLOCK 2 — PILLAR SNAPSHOT ============================ */}
        <div className={`mb-16 transition-opacity ${loadingMain ? "opacity-60" : "opacity-100"}`}>
          {isFiltered && primaryPillars.length > 0 && <WhatThisMeans>{pillarNarrative}</WhatThisMeans>}
          <div className="flex items-center gap-2 mb-6 pb-3 border-b border-slate-700/60">
            <h2 className="text-xl font-bold text-slate-100">Pillar snapshot</h2>
            <PremiumInfo id="pillarSnapshot" />
          </div>
          {primaryPillars.length === 0 && isFree ? (
            <LockedPanel
              variant="compact"
              title="Pillar snapshot"
              description="Pillar-level benchmarks across the market and your segment are part of Premium."
            />
          ) : primaryPillars.length === 0 ? (
            <div className="rounded-xl border border-primary/15 bg-brand-navy-2/40 p-8 text-center text-slate-400">
              {loadingMain ? "Loading pillars…" : "No pillar data for this selection."}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {primaryPillars.map((p) => {
                const r = resolve(p.confidence, p.seg_pct, p.overall_pct)
                const accent = pillarEmphasis.get(p.pillar)
                const notable = !!accent
                // Static class strings so Tailwind can detect them at build time.
                const tileClass = notable
                  ? {
                      emerald: "border-emerald-400/60 bg-brand-navy-2/70 ring-1 ring-emerald-400/15",
                      amber: "border-amber-400/60 bg-brand-navy-2/70 ring-1 ring-amber-400/15",
                      primary: "border-primary/60 bg-brand-navy-2/70 ring-1 ring-primary/15",
                    }[accent]
                  : "border-slate-700/40 bg-brand-navy-2/25"
                return (
                  <div
                    key={p.pillar}
                    className={`rounded-xl border p-6 flex flex-col items-center text-center transition-colors ${tileClass}`}
                  >
                    <CircularGauge
                      value={Math.round(r.value * 100)}
                      max={100}
                      size={84}
                      stroke={8}
                      label={formatPct(r.value)}
                    />
                    <p
                      className={`text-xs mt-3 leading-tight ${
                        notable ? "font-semibold text-slate-100" : "font-medium text-slate-400"
                      }`}
                    >
                      {p.short_name}
                    </p>
                    {p.metric_label && (
                      <p
                        className={`text-[11px] mt-1 leading-snug ${
                          notable ? "text-slate-400" : "text-slate-600"
                        }`}
                      >
                        {p.metric_label}
                      </p>
                    )}
                    {/* "You vs market" — only meaningful when a segment filter is active and
                        the segment value is shown (not a suppression fallback). */}
                    {isFiltered &&
                      !r.isFallback &&
                      (() => {
                        const diffPts = Math.round((p.seg_pct - p.overall_pct) * 100)
                        const ahead = diffPts >= 2
                        const behind = diffPts <= -2
                        const directional = isDirectionalPillar(p)
                        const Icon = ahead ? TrendingUp : TrendingDown
                        // Direction is carried by the icon, not colour. Directional pillars use a
                        // single teal accent for both above and below; neutral pillars (e.g.
                        // Operational Pressure, Leadership Expectations) and "in line" stay muted grey.
                        const tone = directional && (ahead || behind) ? "text-primary" : "text-slate-400"
                        const label = directional
                          ? ahead
        ? `${Math.abs(diffPts)} pts above`
        : behind
        ? `${Math.abs(diffPts)} pts below`
        : "In line"
                          : ahead
                            ? `${Math.abs(diffPts)} pts above market`
                            : behind
                              ? `${Math.abs(diffPts)} pts below market`
                              : "In line with market"
                        return (
                          <div className="mt-2.5 flex flex-col items-center gap-1 rounded-md bg-slate-800/40 px-2 py-1">
                            <span className={`inline-flex items-center gap-1 text-sm font-semibold ${tone}`}>
                              {(ahead || behind) && <Icon className="h-4 w-4" aria-hidden="true" />}
                              {label}
                            </span>
                            <span className="text-xs text-slate-400">Market: {formatPct(p.overall_pct)}</span>
                          </div>
                        )
                      })()}
                    <BaseLine base={p.seg_base_n} className="mt-2" />
                    {r.isLimited && (
                      <span className="mt-1 text-[10px] font-medium text-amber-400">Limited sample</span>
                    )}
                    {r.isFallback && <FallbackNote className="mt-1" />}
                  </div>
                )
              })}
            </div>
          )}

          {/* Secondary, de-emphasised tile: International Remote Work (hidden on 2025) */}
          {!is2025 && remotePillar &&
            (() => {
              const r = resolve(remotePillar.confidence, remotePillar.seg_pct, remotePillar.overall_pct)
              return (
                <div className="mt-4 flex">
                  <div className="rounded-lg border border-slate-700/50 bg-brand-navy-2/50 px-4 py-3 inline-flex items-center gap-3">
                    <CircularGauge
                      value={Math.round(r.value * 100)}
                      max={100}
                      size={48}
                      stroke={6}
                      label={formatPct(r.value)}
                    />
                    <div className="text-left">
                      <span className="text-xs text-slate-400 leading-tight block">{remotePillar.short_name}</span>
                      {remotePillar.metric_label && (
                        <span className="text-[11px] text-slate-500 leading-snug block">
                          {remotePillar.metric_label}
                        </span>
                      )}
                      <BaseLine base={remotePillar.seg_base_n} className="block" />
                      {r.isFallback && <FallbackNote />}
                    </div>
                  </div>
                </div>
              )
            })()}
        </div>
        </>
        )}

        {/* ============================ BLOCK 4 — YEAR-ON-YEAR TRENDS (2026 only) ============================ */}
        {/* In the tabbed view the year selector lives on Explore, so Trends always shows 2025 → 2026. */}
        {showTrends && (showTabs || !is2025) && (
        <YoYTrendsSection
          className={showTabs ? "mb-8" : "mb-16"}
          trendScope={trendScope}
          onScopeChange={setTrendScope}
          yoy={yoy}
          yoyMarket={yoyMarket}
          loadingYoY={loadingYoY}
          loadingYoYMarket={loadingYoYMarket}
          isFree={isFree}
          unlockRef={trendsUnlockRef}
          onLockedSelect={focusTrendsUnlock}
        />
        )}

        {/* ============================ BLOCK 3 — FULL BREAKDOWNS ============================ */}
        {showExplore && (
          <DetailedBreakdowns
            sections={sections}
            loading={loadingMain}
            isFiltered={isFiltered}
            focusedSection={focusedSection}
            onFocusedSectionChange={setFocusedSection}
            lockedContent={isFree ? freeBreakdownRows() : undefined}
          />
        )}
      </main>

      <GlobalFooter hidePartnersLink />
    </div>
  )
}
