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
  industry: string
  industry_group: string
  size_band: string
  contributed: string
  is_new: boolean
  contributed_at: string
  answers: Record<string, number[]>
}

export type Filters = {
  region: string | null
  size: string | null
  priority: string | null
  aiStage: string | null
}

export type FilterKey = keyof Filters

export type Bar = { label: string; count: number; pct: number }

export type Tally = {
  base: number
  meetsFloor: boolean
  multi: boolean
  bars: Bar[]
}

export type Stat = {
  label: string
  count: number
  base: number
  pct: number
  meetsFloor: boolean
}

export type StageName = "Review underway" | "Review planned" | "Being considered"

export type PipelineSort = "stage" | "timing" | "newest"

export type PipelineRow = {
  id: string
  stage: StageName
  stageIndex: number
  timing: string | null
  timingIndex: number
  reviewAreas: string[]
  industryGroup: string
  hqCountry: string
  sizeBand: string
  isNew: boolean
  contributed: string
  contributedAt: string
  detail: { title: string; items: string[] }[]
  specialist: { title: string; groups: { title: string; items: string[] }[] } | null
}

const data = sample as unknown as {
  meta: { floor: number; sample_size: number }
  areas: Area[]
  questions: Question[]
  orgs: RawOrg[]
}

export const FLOOR = data.meta.floor
export const TOTAL_ORGS = data.orgs.length
export const DEFAULT_AREA_SLUG = "learning"
export const DEFAULT_QUESTION_KEY = "hr_pressures"
export const EMPTY_FILTERS: Filters = { region: null, size: null, priority: null, aiStage: null }
export const STAGE_NAMES: StageName[] = ["Review underway", "Review planned", "Being considered"]

const QUESTIONS = new Map(data.questions.map((q) => [q.key, q]))
const NO_INVESTMENT = "No new or expanded investment is currently planned"
const BUDGET_UP = ["Increase significantly", "Increase somewhat"]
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

function makeStat(label: string, count: number, base: number): Stat {
  return { label, count, base, pct: pct(count, base), meetsFloor: base >= FLOOR }
}

export function getAreas(): Area[] {
  return data.areas
}

export function getArea(slug: string | null | undefined): Area {
  return data.areas.find((a) => a.slug === slug) ?? data.areas.find((a) => a.slug === DEFAULT_AREA_SLUG)!
}

export function isAreaSlug(slug: string | null | undefined) {
  return data.areas.some((a) => a.slug === slug)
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

export function getFilterOptions(): Record<FilterKey, string[]> {
  const present = new Set(data.orgs.map((o) => o.hq_region))
  const regions = [
    ...REGION_ORDER.filter((r) => present.has(r)),
    ...[...present].filter((r) => !REGION_ORDER.includes(r)).sort(),
  ]
  return {
    region: regions,
    size: question("hr_segment_employee_count").options,
    priority: question("hr_priority_areas").options,
    aiStage: question("hr_ai_stage").options,
  }
}

export const FILTER_LABELS: Record<FilterKey, string> = {
  region: "HQ region",
  size: "Employees",
  priority: "Highest priority",
  aiStage: "AI stage",
}

export type OrgSet = RawOrg[]

export function filterOrgs(filters: Filters): OrgSet {
  return data.orgs.filter(
    (o) =>
      (!filters.region || o.hq_region === filters.region) &&
      (!filters.size || o.size_band === filters.size) &&
      (!filters.priority || chose(o, "hr_priority_areas", [filters.priority])) &&
      (!filters.aiStage || chose(o, "hr_ai_stage", [filters.aiStage])),
  )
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

export function getHeadline(orgs: OrgSet, area: Area) {
  const reviewing = orgs.filter((o) => {
    const pos = o.answers.hr_review_position?.[0]
    return pos !== undefined && pos < 3 && chose(o, "hr_review_areas", [area.label])
  }).length

  const priorityBase = orgs.filter((o) => answered(o, "hr_priority_areas"))
  const investBase = orgs.filter((o) => answered(o, area.keys.invest))
  const budgetBase = orgs.filter((o) => answered(o, "hr_investment_direction"))

  return {
    reviewing: makeStat("Reviewing providers in your category", reviewing, orgs.length),
    priority: makeStat(
      "Call it a top priority",
      priorityBase.filter((o) => chose(o, "hr_priority_areas", [area.label])).length,
      priorityBase.length,
    ),
    invest: makeStat(
      "Plan to invest",
      investBase.filter((o) => !decode(o, area.keys.invest).includes(NO_INVESTMENT)).length,
      investBase.length,
    ),
    budget: makeStat(
      "Budgets going up",
      budgetBase.filter((o) => chose(o, "hr_investment_direction", BUDGET_UP)).length,
      budgetBase.length,
    ),
  }
}

export function getInPlace(orgs: OrgSet, area: Area): Stat[] {
  const hasTech = area.tech.length > 0
  const hasProviders = area.providers.length > 0
  const stats: Stat[] = []
  if (hasTech) {
    const base = orgs.filter((o) => answered(o, "hr_tech_in_use"))
    stats.push(
      makeStat(
        "Use dedicated technology",
        base.filter((o) => chose(o, "hr_tech_in_use", area.tech)).length,
        base.length,
      ),
    )
  }
  if (hasProviders) {
    const base = orgs.filter((o) => answered(o, "hr_external_providers"))
    stats.push(
      makeStat(
        "Use an external provider",
        base.filter((o) => chose(o, "hr_external_providers", area.providers)).length,
        base.length,
      ),
    )
  }
  if (hasTech || hasProviders) {
    const base = orgs.filter(
      (o) => (!hasTech || answered(o, "hr_tech_in_use")) && (!hasProviders || answered(o, "hr_external_providers")),
    )
    stats.push(
      makeStat(
        "Nothing in place yet",
        base.filter(
          (o) =>
            !(hasTech && chose(o, "hr_tech_in_use", area.tech)) &&
            !(hasProviders && chose(o, "hr_external_providers", area.providers)),
        ).length,
        base.length,
      ),
    )
  }
  return stats
}

export function getOnTheirMind(orgs: OrgSet, area: Area) {
  const prioritizers = orgs.filter((o) => chose(o, "hr_priority_areas", [area.label]))
  return {
    pressures: tallyQuestion(prioritizers, "hr_pressures", 5),
    outcomes: tallyQuestion(prioritizers, "hr_desired_outcomes", 5),
  }
}

export function getAiProfile(orgs: OrgSet, area: Area) {
  const stages = tallyQuestion(orgs, "hr_ai_stage")
  let inCategory: Stat | null = null
  if (area.ai.length > 0) {
    const base = orgs.filter((o) => answered(o, "hr_ai_stage"))
    inCategory = makeStat(
      "Use AI in this category",
      base.filter((o) => chose(o, "hr_ai_use_areas", area.ai)).length,
      base.length,
    )
  }
  return { stages, inCategory }
}

function monthValue(label: string) {
  const [m, y] = label.split(" ")
  return Number(y) * 12 + Math.max(0, MONTHS.indexOf(m))
}

function toRow(o: RawOrg): PipelineRow {
  const stageIndex = o.answers.hr_review_position[0]
  const timingIdx = o.answers.hr_review_decision_timing?.[0]
  const aiStage = decode(o, "hr_ai_stage")
  const aiAreas = decode(o, "hr_ai_use_areas")
  const detail = [
    { title: "Priorities", items: decode(o, "hr_priority_areas") },
    { title: "Pressures", items: decode(o, "hr_pressures") },
    { title: "Outcomes they want", items: decode(o, "hr_desired_outcomes") },
    { title: "Technology in place", items: decode(o, "hr_tech_in_use") },
    { title: "External providers", items: decode(o, "hr_external_providers") },
    { title: "AI", items: [...aiStage, ...aiAreas.map((a) => `Used in: ${a}`)] },
    { title: "Budget direction", items: decode(o, "hr_investment_direction") },
    { title: "Scope of role", items: decode(o, "hr_remit_scope") },
  ].filter((g) => g.items.length > 0)

  const specialistLabel = decode(o, "hr_specialist_area")[0]
  const specialistArea = data.areas.find((a) => a.label === specialistLabel)
  let specialist: PipelineRow["specialist"] = null
  if (specialistArea) {
    const groups = [
      { title: "How they work today", items: decode(o, specialistArea.keys.approach) },
      { title: "What they want to fix", items: decode(o, specialistArea.keys.needs) },
      { title: "What they plan to buy", items: decode(o, specialistArea.keys.invest) },
    ].filter((g) => g.items.length > 0)
    if (groups.length > 0) specialist = { title: specialistArea.label, groups }
  }

  return {
    id: o.id,
    stage: STAGE_NAMES[stageIndex],
    stageIndex,
    timing: timingIdx !== undefined ? question("hr_review_decision_timing").options[timingIdx] : null,
    timingIndex: timingIdx ?? 99,
    reviewAreas: decode(o, "hr_review_areas"),
    industryGroup: o.industry_group,
    hqCountry: o.hq_country,
    sizeBand: o.size_band,
    isNew: o.is_new,
    contributed: o.contributed,
    contributedAt: o.contributed_at,
    detail,
    specialist,
  }
}

export function getPipeline(
  orgs: OrgSet,
  options: { areaLabel?: string | null; sort?: PipelineSort } = {},
): PipelineRow[] {
  const { areaLabel = null, sort = "stage" } = options
  const contributed = new Map(orgs.map((o) => [o.id, monthValue(o.contributed)]))
  const rows = orgs
    .filter((o) => {
      const pos = o.answers.hr_review_position?.[0]
      return pos !== undefined && pos < 3
    })
    .map(toRow)
    .filter((r) => !areaLabel || r.reviewAreas.includes(areaLabel))

  const byId = (a: PipelineRow, b: PipelineRow) => a.id.localeCompare(b.id)
  const newest = (a: PipelineRow, b: PipelineRow) =>
    (contributed.get(b.id) ?? 0) - (contributed.get(a.id) ?? 0) || Number(b.isNew) - Number(a.isNew)

  return rows.sort((a, b) => {
    if (sort === "timing") return a.timingIndex - b.timingIndex || a.stageIndex - b.stageIndex || byId(a, b)
    if (sort === "newest") return newest(a, b) || a.stageIndex - b.stageIndex || byId(a, b)
    return a.stageIndex - b.stageIndex || a.timingIndex - b.timingIndex || byId(a, b)
  })
}

export function getStageCounts(rows: PipelineRow[]): Record<StageName, number> {
  const counts = { "Review underway": 0, "Review planned": 0, "Being considered": 0 } as Record<StageName, number>
  for (const r of rows) counts[r.stage]++
  return counts
}
