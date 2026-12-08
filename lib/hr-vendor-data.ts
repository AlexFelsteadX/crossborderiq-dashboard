import sample from "./hr-vendor-sample.json"

// Every calculation for the HR vendor preview lives here. Components only call
// these functions, so the sample JSON can later be swapped for real data
// without touching the UI.

export type QuestionType = "single" | "multi"

export type Question = {
  key: string
  block: string
  type: QuestionType
  text: string
  options: string[]
}

export type Area = {
  slug: string
  label: string
  keys: { approach: string; needs: string; invest: string }
  tech: string[]
  providers: string[]
  ai: string[]
}

type RawOrg = {
  id: string
  hq_country: string
  hq_region: string
  based_country: string
  based_region: string
  industry: string
  industry_group: string
  sub_sector: string
  sub_sector_group: string
  size_band: string
  contributed: string
  is_new: boolean
  contributed_at: string
  answers: Record<string, number[]>
}

export type Filters = {
  services: string[]
  priority: string | null
  region: string | null
  size: string | null
  aiStage: string | null
}

export type SingleFilterKey = "priority" | "region" | "size" | "aiStage"

export type Bar = { label: string; count: number; pct: number }

export type Tally = {
  base: number
  meetsFloor: boolean
  multi: boolean
  bars: Bar[]
}

export type StageName = "Review underway" | "Review planned" | "Being considered"

export type PipelineSort = "stage" | "timing" | "newest"

export type DetailSection = { heading: string; items: string[] }

export type DetailGroup = { title: string; heading?: string; items: string[]; sections?: DetailSection[] }

export type PipelineRow = {
  id: string
  stage: StageName
  stageIndex: number
  timing: string | null
  timingIndex: number
  reviewAreas: string[]
  summary: string
  isNew: boolean
  contributed: string
  contributedAt: string
  detail: DetailGroup[]
  specialist: { title: string; groups: DetailGroup[] } | null
}

const data = sample as unknown as {
  meta: { floor: number; sample_size: number; sub_sector_min_shared: number }
  areas: Area[]
  questions: Question[]
  orgs: RawOrg[]
}

export const FLOOR = data.meta.floor
export const TOTAL_ORGS = data.orgs.length
export const DEFAULT_QUESTION_KEY = "hr_pressures"
export const EMPTY_FILTERS: Filters = { services: [], priority: null, region: null, size: null, aiStage: null }
export const STAGE_NAMES: StageName[] = ["Review underway", "Review planned", "Being considered"]
export const STAGE_PARAMS: Record<StageName, string> = {
  "Review underway": "underway",
  "Review planned": "planned",
  "Being considered": "considered",
}

export function stageFromParam(param: string | null | undefined): StageName | null {
  return STAGE_NAMES.find((s) => STAGE_PARAMS[s] === param) ?? null
}
export const SIZE_BANDS = ["Under 1,000", "1,000 to 4,999", "5,000 to 9,999", "10,000+"]

const QUESTIONS = new Map(data.questions.map((q) => [q.key, q]))
const SIZE_BAND_MAP: Record<string, string> = {
  "Fewer than 250": "Under 1,000",
  "250 – 999": "Under 1,000",
  "1,000 – 4,999": "1,000 to 4,999",
  "5,000 – 9,999": "5,000 to 9,999",
  "10,000 – 24,999": "10,000+",
  "25,000 – 49,999": "10,000+",
  "50,000+": "10,000+",
}
const REGION_ORDER = [
  "UK & Ireland",
  "Continental Europe",
  "Middle East",
  "Africa",
  "North America",
  "Latin America",
  "Asia-Pacific (APAC)",
]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function pct(count: number, base: number) {
  return base > 0 ? Math.round((count / base) * 100) : 0
}

function question(key: string): Question {
  const q = QUESTIONS.get(key)
  if (!q) throw new Error(`Unknown question ${key}`)
  return q
}

function decode(org: RawOrg, key: string): string[] {
  const idx = org.answers[key]
  if (!idx) return []
  const { options } = question(key)
  return idx.map((i) => options[i]).filter(Boolean)
}

function answered(org: RawOrg, key: string) {
  return Array.isArray(org.answers[key])
}

function chose(org: RawOrg, key: string, labels: string[]) {
  return decode(org, key).some((label) => labels.includes(label))
}

function reviewStage(org: RawOrg) {
  const pos = org.answers.hr_review_position?.[0]
  return pos !== undefined && pos < 3 ? pos : null
}

export function sizeBand(formBand: string) {
  return SIZE_BAND_MAP[formBand] ?? formBand
}

export function getAreas(): Area[] {
  return data.areas
}

export function serviceLabels(slugs: string[]): string[] {
  return data.areas.filter((a) => slugs.includes(a.slug)).map((a) => a.label)
}

export function getQuestion(key: string | null | undefined): Question {
  return QUESTIONS.get(key ?? "") ?? question(DEFAULT_QUESTION_KEY)
}

export function isQuestionKey(key: string | null | undefined) {
  return QUESTIONS.has(key ?? "")
}

export function getQuestionGroups(): { block: string; questions: Question[] }[] {
  const groups: { block: string; questions: Question[] }[] = []
  for (const q of data.questions) {
    const last = groups[groups.length - 1]
    if (last && last.block === q.block) last.questions.push(q)
    else groups.push({ block: q.block, questions: [q] })
  }
  return groups
}

export function blockNote(block: string): string | null {
  if (block.startsWith("Local market")) return "Asked only of leaders based in this market."
  if (block.startsWith("Specialist:")) return "Asked only of leaders who chose this area."
  return null
}

export function getFilterOptions(): Record<SingleFilterKey, string[]> {
  const present = new Set(data.orgs.map((o) => o.hq_region))
  const regions = [
    ...REGION_ORDER.filter((r) => present.has(r)),
    ...[...present].filter((r) => !REGION_ORDER.includes(r)).sort(),
  ]
  return {
    priority: question("hr_priority_areas").options,
    region: regions,
    size: SIZE_BANDS,
    aiStage: question("hr_ai_stage").options,
  }
}

export const FILTER_LABELS: Record<SingleFilterKey | "services", string> = {
  services: "Services you provide",
  priority: "Highest priority",
  region: "HQ location",
  size: "Number of employees",
  aiStage: "AI stage",
}

export function sanitizeFilters(raw: Partial<Record<keyof Filters, string | undefined>>): Filters {
  const options = getFilterOptions()
  const pick = (key: SingleFilterKey) => {
    const v = raw[key]
    return v && options[key].includes(v) ? v : null
  }
  const slugs = new Set(data.areas.map((a) => a.slug))
  return {
    services: (raw.services ?? "").split(",").filter((s) => slugs.has(s)),
    priority: pick("priority"),
    region: pick("region"),
    size: pick("size"),
    aiStage: pick("aiStage"),
  }
}

export type OrgSet = RawOrg[]

export const SAMPLE_ORGS: OrgSet = data.orgs

type LiveOrg = {
  id?: string | number | null
  hq_country?: string | null
  hq_region?: string | null
  based_country?: string | null
  based_region?: string | null
  industry?: string | null
  industry_group?: string | null
  size_band?: string | null
  sub_sector?: string | null
  sub_sector_group?: string | null
  event?: string | null
  loaded_at?: string | null
  answers?: Record<string, unknown> | null
}

const EMEA_REGIONS = ["Middle East", "UK & Ireland", "Continental Europe", "Africa"]
const AMERICAS_REGIONS = ["North America", "Latin America"]
const warnedAnswers = new Set<string>()

function liveEvent(region: string | null | undefined) {
  if (!region) return "People 1st Virtual Leaders Exchange"
  if (EMEA_REGIONS.includes(region)) return "People 1st EMEA Virtual Leaders Exchange"
  if (AMERICAS_REGIONS.includes(region)) return "People 1st Americas Virtual Leaders Exchange"
  if (region === "Asia-Pacific (APAC)" || region === "Asia-Pacific") return "People 1st APAC Virtual Leaders Exchange"
  return "People 1st Virtual Leaders Exchange"
}

function liveAnswers(raw: LiveOrg["answers"]): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const [key, value] of Object.entries(raw ?? {})) {
    const q = QUESTIONS.get(key)
    if (!q) continue
    const indexes: number[] = []
    for (const text of Array.isArray(value) ? value : [value]) {
      if (typeof text !== "string") continue
      const i = q.options.indexOf(text)
      if (i === -1) {
        const id = `${key}\u0000${text}`
        if (!warnedAnswers.has(id)) {
          warnedAnswers.add(id)
          console.warn(`[hr-preview] Live answer for "${key}" does not match any option: "${text}"`)
        }
      } else if (!indexes.includes(i)) {
        indexes.push(i)
      }
    }
    // An answer with no recognized option is left out rather than counted as a response.
    if (indexes.length > 0) out[key] = indexes
  }
  return out
}

// Converts rows from get_hr_preview_data into the same shape as the sample organizations.
export function fromLive(rows: unknown): OrgSet {
  if (!Array.isArray(rows)) return []
  const now = new Date()
  return (rows as LiveOrg[]).map((row) => {
    const loaded = row.loaded_at ? new Date(row.loaded_at) : null
    const valid = loaded !== null && !Number.isNaN(loaded.getTime())
    return {
      id: String(row.id ?? ""),
      hq_country: row.hq_country ?? "",
      hq_region: row.hq_region ?? "",
      based_country: row.based_country ?? "",
      based_region: row.based_region ?? "",
      industry: row.industry ?? "",
      industry_group: row.industry_group ?? "",
      sub_sector: row.sub_sector ?? "",
      sub_sector_group: row.sub_sector_group ?? "",
      size_band: row.size_band ?? "",
      contributed: valid ? `${MONTHS[loaded.getMonth()]} ${loaded.getFullYear()}` : "",
      is_new: valid && loaded.getMonth() === now.getMonth() && loaded.getFullYear() === now.getFullYear(),
      contributed_at: liveEvent(row.based_region),
      answers: liveAnswers(row.answers),
    }
  })
}

// Applies the four single-select filters. "Services you provide" is applied
// separately because it means different things on each tab.
export function filterOrgs(filters: Filters, source: OrgSet = SAMPLE_ORGS): OrgSet {
  return source.filter(
    (o) =>
      (!filters.region || o.hq_region === filters.region) &&
      (!filters.size || sizeBand(o.size_band) === filters.size) &&
      (!filters.priority || chose(o, "hr_priority_areas", [filters.priority])) &&
      (!filters.aiStage || chose(o, "hr_ai_stage", [filters.aiStage])),
  )
}

export function prioritizingServices(orgs: OrgSet, services: string[]): OrgSet {
  const labels = serviceLabels(services)
  if (labels.length === 0) return orgs
  return orgs.filter((o) => chose(o, "hr_priority_areas", labels))
}

export function tallyQuestion(orgs: OrgSet, key: string, limit?: number): Tally {
  const q = question(key)
  const respondents = orgs.filter((o) => answered(o, key))
  const counts = q.options.map(() => 0)
  for (const o of respondents) for (const i of o.answers[key]) if (i in counts) counts[i]++
  let bars = q.options.map((label, i) => ({ label, count: counts[i], pct: pct(counts[i], respondents.length) }))
  if (q.type === "multi") bars = [...bars].sort((a, b) => b.count - a.count)
  if (limit) bars = bars.slice(0, limit)
  return {
    base: respondents.length,
    meetsFloor: respondents.length >= FLOOR,
    multi: q.type === "multi",
    bars,
  }
}

export function getMarketInsights(orgs: OrgSet) {
  return {
    pressures: tallyQuestion(orgs, "hr_pressures", 5),
    outcomes: tallyQuestion(orgs, "hr_desired_outcomes", 5),
    aiStages: tallyQuestion(orgs, "hr_ai_stage"),
    tech: tallyQuestion(orgs, "hr_tech_in_use", 10),
    providers: tallyQuestion(orgs, "hr_external_providers", 10),
  }
}

function monthValue(label: string) {
  const [m, y] = label.split(" ")
  const year = Number(y)
  return Number.isFinite(year) ? year * 12 + Math.max(0, MONTHS.indexOf(m)) : 0
}

// New responses split AI areas into in use and testing or planning. Older responses
// only have the combined hr_ai_use_areas answer, so it is shown with the combined wording.
function aiGroup(o: RawOrg): DetailGroup | null {
  const stage = decode(o, "hr_ai_stage")[0]
  const inUse = decode(o, "hr_ai_areas_in_use")
  const planned = decode(o, "hr_ai_areas_planned")
  const sections: DetailSection[] = []
  if (inUse.length > 0 || planned.length > 0) {
    if (inUse.length > 0) sections.push({ heading: "Using AI in:", items: inUse })
    if (planned.length > 0) sections.push({ heading: "Testing or planning AI in:", items: planned })
  } else {
    const combined = decode(o, "hr_ai_use_areas")
    if (combined.length > 0) sections.push({ heading: "Using, testing or planning AI in:", items: combined })
  }
  if (!stage && sections.length === 0) return null
  return { title: "AI", heading: stage ? `Stage: ${stage}` : undefined, items: [], sections }
}

function toRow(o: RawOrg, stageIndex: number): PipelineRow {
  const timingIdx = o.answers.hr_review_decision_timing?.[0]
  const ai = aiGroup(o)
  const detail: DetailGroup[] = [
    { title: "Priorities", items: decode(o, "hr_priority_areas") },
    { title: "Pressures", items: decode(o, "hr_pressures") },
    { title: "Outcomes they want", items: decode(o, "hr_desired_outcomes") },
    { title: "Technology in place", items: decode(o, "hr_tech_in_use") },
    { title: "External providers", items: decode(o, "hr_external_providers") },
    ...(ai ? [ai] : []),
    { title: "Budget direction", items: decode(o, "hr_investment_direction") },
    { title: "Scope of role", items: decode(o, "hr_remit_scope") },
  ].filter((g) => g.items.length > 0 || g.heading || (g.sections?.length ?? 0) > 0)

  const specialistLabel = decode(o, "hr_specialist_area")[0]
  const specialistArea = data.areas.find((a) => a.label === specialistLabel)
  let specialist: PipelineRow["specialist"] = null
  if (specialistArea) {
    const groups = [
      { title: "What they do today", items: decode(o, specialistArea.keys.approach) },
      { title: "What they want to improve", items: decode(o, specialistArea.keys.needs) },
      { title: "Where they plan to invest", items: decode(o, specialistArea.keys.invest) },
    ].filter((g) => g.items.length > 0)
    if (groups.length > 0) specialist = { title: `Additional insights on ${specialistArea.label}`, groups }
  }

  return {
    id: o.id,
    stage: STAGE_NAMES[stageIndex],
    stageIndex,
    timing: timingIdx !== undefined ? question("hr_review_decision_timing").options[timingIdx] : null,
    timingIndex: timingIdx ?? 99,
    reviewAreas: decode(o, "hr_review_areas"),
    summary: [
      o.sub_sector,
      o.size_band && `${o.size_band} employees`,
      o.hq_country && `HQ ${o.hq_country}`,
      o.based_country && `Leader based in ${o.based_country}`,
    ]
      .filter(Boolean)
      .join(" · "),
    isNew: o.is_new,
    contributed: o.contributed,
    contributedAt: o.contributed_at,
    detail,
    specialist,
  }
}

export function getPipeline(
  orgs: OrgSet,
  options: { services?: string[]; sort?: PipelineSort } = {},
): PipelineRow[] {
  const { services = [], sort = "stage" } = options
  const labels = serviceLabels(services)
  const contributed = new Map(orgs.map((o) => [o.id, monthValue(o.contributed)]))
  const rows: PipelineRow[] = []
  for (const o of orgs) {
    const stage = reviewStage(o)
    if (stage === null) continue
    if (labels.length > 0 && !chose(o, "hr_review_areas", labels)) continue
    rows.push(toRow(o, stage))
  }

  const byId = (a: PipelineRow, b: PipelineRow) => a.id.localeCompare(b.id)
  const newest = (a: PipelineRow, b: PipelineRow) =>
    (contributed.get(b.id) ?? 0) - (contributed.get(a.id) ?? 0) || Number(b.isNew) - Number(a.isNew)

  return rows.sort((a, b) => {
    if (sort === "timing") return a.timingIndex - b.timingIndex || a.stageIndex - b.stageIndex || byId(a, b)
    if (sort === "newest") return newest(a, b) || a.stageIndex - b.stageIndex || byId(a, b)
    return a.stageIndex - b.stageIndex || a.timingIndex - b.timingIndex || byId(a, b)
  })
}

export type NotReviewingSort = "budget" | "newest"

export type NotReviewingRow = {
  id: string
  budget: string | null
  budgetRank: number
  priorities: string[]
  summary: string
  isNew: boolean
  contributed: string
  contributedAt: string
  detail: DetailGroup[]
  specialist: PipelineRow["specialist"]
}

const NOT_REVIEWING_DETAIL_ORDER = [
  "Pressures",
  "Outcomes they want",
  "Priorities",
  "Technology in place",
  "External providers",
  "AI",
  "Budget direction",
  "Scope of role",
]

// Increases first (in option order, so the largest comes first), then no change,
// then unconfirmed plans, then decreases. Anything unrecognized or unanswered sorts last.
function budgetRanks(): Map<string, number> {
  const bucket = (label: string) => {
    const l = label.toLowerCase()
    if (l.startsWith("increase")) return 0
    if (l.startsWith("stay")) return 1
    if (l.includes("not yet confirmed")) return 2
    if (l.startsWith("decrease")) return 3
    return 4
  }
  const ordered = question("hr_investment_direction")
    .options.map((label, i) => ({ label, i, b: bucket(label) }))
    .sort((a, b) => a.b - b.b || a.i - b.i)
  return new Map(ordered.map((o, rank) => [o.label, rank]))
}

// Organizations with no provider review: they answered "No review is currently planned"
// or did not answer the review question. Never overlaps with getPipeline.
export function getNotReviewing(
  orgs: OrgSet,
  options: { services?: string[]; sort?: NotReviewingSort } = {},
): NotReviewingRow[] {
  const { services = [], sort = "budget" } = options
  const labels = serviceLabels(services)
  const ranks = budgetRanks()
  const contributed = new Map(orgs.map((o) => [o.id, monthValue(o.contributed)]))
  const rows: NotReviewingRow[] = []
  for (const o of orgs) {
    if (reviewStage(o) !== null) continue
    if (labels.length > 0 && !chose(o, "hr_priority_areas", labels)) continue
    const base = toRow(o, 0)
    const budget = decode(o, "hr_investment_direction")[0] ?? null
    rows.push({
      id: base.id,
      budget,
      budgetRank: budget !== null ? (ranks.get(budget) ?? ranks.size) : ranks.size + 1,
      priorities: decode(o, "hr_priority_areas"),
      summary: base.summary,
      isNew: base.isNew,
      contributed: base.contributed,
      contributedAt: base.contributedAt,
      detail: [...base.detail].sort(
        (a, b) => NOT_REVIEWING_DETAIL_ORDER.indexOf(a.title) - NOT_REVIEWING_DETAIL_ORDER.indexOf(b.title),
      ),
      specialist: base.specialist,
    })
  }

  const newest = (a: NotReviewingRow, b: NotReviewingRow) =>
    (contributed.get(b.id) ?? 0) - (contributed.get(a.id) ?? 0) || Number(b.isNew) - Number(a.isNew)
  const byId = (a: NotReviewingRow, b: NotReviewingRow) => a.id.localeCompare(b.id)

  return rows.sort((a, b) => {
    if (sort === "newest") return newest(a, b) || a.budgetRank - b.budgetRank || byId(a, b)
    return a.budgetRank - b.budgetRank || newest(a, b) || byId(a, b)
  })
}

export function getStageCounts(rows: PipelineRow[]): Record<StageName, number> {
  const counts = { "Review underway": 0, "Review planned": 0, "Being considered": 0 } as Record<StageName, number>
  for (const r of rows) counts[r.stage]++
  return counts
}
