import { floorBreakdownRow } from "@/lib/ask-cbiq-floor"

type Row = Record<string, unknown>

const PCT_KEY = /(?:^|_)(?:pct|percent|percentage|share)(?:_|$)/i
// Keys whose numbers are bases or counts, never percentages.
const COUNT_KEY = /(?:^|_)(?:base|bases|n|count|counts|total|respondents|matching)(?:_|$)/i
// Sums a little over 100 come from rounding in single-answer questions.
const MULTI_ANSWER_THRESHOLD = 100.5

const isRecord = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v)
const text = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)

function numeric(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  if (typeof v === "string" && /^-?\d+(?:\.\d+)?$/.test(v.trim())) return Number(v)
  return null
}

function collectPctValues(value: unknown, out: number[] = []): number[] {
  if (Array.isArray(value)) value.forEach((v) => collectPctValues(v, out))
  else if (isRecord(value)) {
    for (const [key, v] of Object.entries(value)) {
      const n = PCT_KEY.test(key) ? numeric(v) : null
      if (n !== null) out.push(n)
      else collectPctValues(v, out)
    }
  }
  return out
}

/** 100 when every percentage in the set is stored as a fraction (0.7916), otherwise 1. */
export function percentScale(values: number[]): 1 | 100 {
  return values.length > 0 && values.every((v) => Math.abs(v) <= 1) ? 100 : 1
}

/** Rounds every percentage field to a whole number percent, for example 0.7916 to 79. */
export function wholePercents<T>(value: T, scale: 1 | 100 = percentScale(collectPctValues(value))): T {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk)
    if (!isRecord(v)) return v
    const out: Row = {}
    for (const [key, inner] of Object.entries(v)) {
      const n = PCT_KEY.test(key) ? numeric(inner) : null
      out[key] = n !== null ? Math.round(n * scale) : walk(inner)
    }
    return out
  }
  return walk(value) as T
}

/** One question's rows: whole-number percentages beside their bases, plus whether it allows several answers. */
export function shapeBreakdown(rows: Row[], year: number) {
  const scale = percentScale(collectPctValues(rows))
  const overall = rows.map((r) => numeric(r.overall_pct)).filter((n): n is number => n !== null)
  const first = rows[0] ?? {}
  return {
    q_code: first.q_code,
    question_label: first.question_label,
    survey_year: year,
    multiple_answers: overall.length > 0 ? overall.reduce((a, b) => a + b, 0) * scale > MULTI_ANSWER_THRESHOLD : null,
    options: rows.map((row) => {
      const { q_code: _code, question_key: _key, question_label: _label, ...rest } = floorBreakdownRow(row)
      return wholePercents(rest, scale)
    }),
  }
}

/** Trend rows with each figure labeled by its survey year. Expects rows already passed through floorTrendRow. */
export function shapeTrendRows(rows: Row[]): Row[] {
  const scale = percentScale(
    rows.flatMap((r) => [numeric(r.pct_2025), numeric(r.pct_2026)]).filter((n): n is number => n !== null),
  )
  return rows.map((row) => {
    const { pct_2025, pct_2026, base_2025, base_2026, delta_pts, ...rest } = row
    const figure = (year: number, pct: unknown, base: unknown) => {
      if (isRecord(pct)) return { year, ...pct }
      const n = numeric(pct)
      return { year, pct: n === null ? null : Math.round(n * scale), base: numeric(base) }
    }
    const delta = numeric(delta_pts)
    const change =
      delta === null ? null : Math.round(scale === 100 && Math.abs(delta) <= 1 ? delta * 100 : delta)
    return {
      ...wholePercents(rest, scale),
      figures: [figure(2025, pct_2025, base_2025), figure(2026, pct_2026, base_2026)],
      ...(change !== null ? { change_2025_to_2026_pts: change } : {}),
    }
  })
}

export type CatalogQuestion = { q_code: string; question_label: string; answer_options: string[] }

function optionLabel(o: unknown): string | null {
  if (typeof o === "string") return text(o)
  if (isRecord(o)) return text(o.answer_option) ?? text(o.label) ?? text(o.option)
  return null
}

/** Question code, label and answer options only. Bases are dropped because they come from a different source. */
export function shapeCatalog(data: unknown): CatalogQuestion[] {
  const rows = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.questions) ? data.questions : []
  const byCode = new Map<string, CatalogQuestion>()
  for (const r of rows) {
    if (!isRecord(r)) continue
    const code = text(r.q_code) ?? text(r.question_code) ?? text(r.code) ?? text(r.question_key)
    if (!code) continue
    const entry = byCode.get(code) ?? {
      q_code: code,
      question_label: text(r.question_label) ?? text(r.label) ?? text(r.question) ?? "",
      answer_options: [],
    }
    const options = Array.isArray(r.answer_options)
      ? r.answer_options
      : Array.isArray(r.options)
        ? r.options
        : r.answer_option != null
          ? [r.answer_option]
          : []
    for (const o of options) {
      const label = optionLabel(o)
      if (label && !entry.answer_options.includes(label)) entry.answer_options.push(label)
    }
    byCode.set(code, entry)
  }
  return Array.from(byCode.values())
}

/** Trimmed, single-spaced and lowercased, for matching a question reference the model passes. */
export const normalizeRef = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase()

/**
 * One entry per q_code from get_premium_breakdown_core rows, so every code is one get_breakdown accepts.
 * Questions without a label are left out.
 */
export function catalogFromBreakdown(data: unknown): CatalogQuestion[] {
  const rows = Array.isArray(data) ? data : []
  const byCode = new Map<string, CatalogQuestion>()
  for (const r of rows) {
    if (!isRecord(r)) continue
    const code = r.q_code == null ? null : text(String(r.q_code))
    const label = text(r.question_label)
    if (!code || !label) continue
    const entry = byCode.get(code) ?? { q_code: code, question_label: label, answer_options: [] }
    const option = typeof r.answer_option === "number" ? String(r.answer_option) : text(r.answer_option)
    if (option && !entry.answer_options.includes(option)) entry.answer_options.push(option)
    byCode.set(code, entry)
  }
  return Array.from(byCode.values())
}

/** True when the answer quotes at least one percentage. */
export const hasPercentFigure = (answer: string) => /\d\s?(?:%|percent\b|per cent\b)/i.test(answer)

export type AllowedFigures = { percents: Set<number>; bases: Set<number> }

const NUMBER_IN_TEXT = /\d[\d,]*(?:\.\d+)?/g

function addFromText(s: string, allowed: AllowedFigures) {
  for (const m of s.matchAll(NUMBER_IN_TEXT)) {
    const n = Math.round(Number(m[0].replace(/,/g, "")))
    if (Number.isFinite(n)) {
      allowed.percents.add(n)
      allowed.bases.add(n)
    }
  }
}

/**
 * Every number the model saw in this exchange's tool results. Bases may match any number; percentages
 * may not match a base or count. Numbers in the member's own question are allowed so it can repeat them.
 */
export function allowedFigures(results: unknown[], question: string): AllowedFigures {
  const allowed: AllowedFigures = { percents: new Set(), bases: new Set() }
  const walk = (v: unknown, countish: boolean) => {
    if (typeof v === "number" && Number.isFinite(v)) {
      const n = Math.round(v)
      allowed.bases.add(n)
      if (!countish) {
        allowed.percents.add(n)
        if (!Number.isInteger(v) && Math.abs(v) <= 1) allowed.percents.add(Math.round(v * 100))
      }
    } else if (typeof v === "string") addFromText(v, allowed)
    else if (Array.isArray(v)) v.forEach((x) => walk(x, countish))
    else if (isRecord(v)) for (const [key, x] of Object.entries(v)) walk(x, countish || COUNT_KEY.test(key))
  }
  results.forEach((r) => walk(r, false))
  addFromText(question, allowed)
  return allowed
}

const PERCENT_FIGURE = /(\d+(?:\.\d+)?)\s?(?:%|percent\b|per cent\b)/gi
const POINTS_FIGURE = /(\d+(?:\.\d+)?)\s?(?:percentage\s+)?(?:points?|pts?)\b/gi
const BASE_FIGURES = [
  /\bbases?(?:\s+(?:of|size))?\s*[:=]?\s*(\d[\d,]*)/gi,
  /\bn\s*=\s*(\d[\d,]*)/gi,
  /\b(\d[\d,]*)\s+(?:respondents|responses|organizations|organisations|companies|members|peers|participants)\b/gi,
]

/** Percentages, point changes and bases in the answer that no tool result from this exchange contains. */
export function findUnverifiedFigures(answer: string, allowed: AllowedFigures): string[] {
  const out = new Set<string>()
  for (const re of [PERCENT_FIGURE, POINTS_FIGURE]) {
    for (const m of answer.matchAll(re)) {
      if (!allowed.percents.has(Math.round(Number(m[1])))) out.add(m[0].trim())
    }
  }
  for (const re of BASE_FIGURES) {
    for (const m of answer.matchAll(re)) {
      if (!allowed.bases.has(Number(m[1].replace(/,/g, "")))) out.add(m[0].trim())
    }
  }
  return Array.from(out)
}
