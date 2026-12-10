export type LeaderOption = { option: string; count: number; pct: number }

export type LeaderQuestion = {
  key: string
  position: number
  block: string
  section: "profile" | "core" | "specialist" | "local_market"
  answer_type: "single" | "multi"
  question: string
  base: number
  locked: boolean
  options: LeaderOption[] | null
  mine: string[]
}

export type LeaderProfile = {
  industry: string | null
  size_band: string | null
  region_group: string | null
}

export type LeaderDashboard = {
  ok: boolean
  error?: string
  is_team: boolean
  has_response: boolean
  leaders: number
  floor: number
  profile: LeaderProfile | null
  questions: LeaderQuestion[]
}

export type PreviewLeader = { ref: string; label: string }

export type Highlight = {
  kind: "most" | "least" | "gap"
  text: string
  question: string
  base: number
}

const GAP_KEYS = new Set(["hr_pressures", "hr_priority_areas", "hr_desired_outcomes"])

export function byPosition(a: LeaderQuestion, b: LeaderQuestion) {
  return a.position - b.position
}

export function isOpen(q: LeaderQuestion): q is LeaderQuestion & { options: LeaderOption[] } {
  return !q.locked && Array.isArray(q.options)
}

export function findQuestion(questions: LeaderQuestion[], key: string) {
  return questions.find((q) => q.key === key)
}

export function sortedOptions(options: LeaderOption[]) {
  return [...options].sort((a, b) => b.pct - a.pct)
}

/** Groups questions by block, keeping position order inside and across blocks. */
export function groupByBlock(questions: LeaderQuestion[], stripPrefix?: string) {
  const groups: { block: string; heading: string; questions: LeaderQuestion[] }[] = []
  for (const q of [...questions].sort(byPosition)) {
    let group = groups.find((g) => g.block === q.block)
    if (!group) {
      const heading = stripPrefix && q.block.startsWith(stripPrefix) ? q.block.slice(stripPrefix.length) : q.block
      group = { block: q.block, heading, questions: [] }
      groups.push(group)
    }
    group.questions.push(q)
  }
  return groups
}

/**
 * Up to three highlights, all computed from unlocked core questions.
 * Ties go to the question that comes first in position order.
 */
export function computeHighlights(questions: LeaderQuestion[]): Highlight[] {
  const core = questions.filter((q) => q.section === "core" && isOpen(q)).sort(byPosition)

  type Pick = { q: LeaderQuestion; option: LeaderOption }
  let most: Pick | null = null
  let least: Pick | null = null
  for (const q of core) {
    if (q.mine.length === 0) continue
    for (const option of q.options ?? []) {
      if (!q.mine.includes(option.option)) continue
      if (!most || option.pct > most.option.pct) most = { q, option }
      if (!least || option.pct < least.option.pct) least = { q, option }
    }
  }

  let gap: Pick | null = null
  for (const q of core) {
    if (!GAP_KEYS.has(q.key) || q.mine.length === 0) continue
    for (const option of q.options ?? []) {
      if (q.mine.includes(option.option)) continue
      if (!gap || option.pct > gap.option.pct) gap = { q, option }
    }
  }

  const out: Highlight[] = []
  if (most) {
    out.push({
      kind: "most",
      text: `You are in step with peers: ${most.option.pct}% also chose ${most.option.option}.`,
      question: most.q.question,
      base: most.q.base,
    })
  }
  if (least && !(most && least.q.key === most.q.key && least.option.option === most.option.option)) {
    out.push({
      kind: "least",
      text: `You stand apart: only ${least.option.pct}% chose ${least.option.option}.`,
      question: least.q.question,
      base: least.q.base,
    })
  }
  if (gap) {
    out.push({
      kind: "gap",
      text: `${gap.option.pct}% of peers named ${gap.option.option}. You did not.`,
      question: gap.q.question,
      base: gap.q.base,
    })
  }
  return out
}
