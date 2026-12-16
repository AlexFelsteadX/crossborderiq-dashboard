import { bandScaleLabel } from "@/lib/scoring"
import type { Severity } from "@/lib/gap-engine"

// Mirrors the rules in lib/gap-engine.ts computeGaps; severity is set per rule, not by a numeric cut-off.
export const SEVERITY_DEFINITION: Record<Severity, string> = {
  critical:
    "Critical: your answer is at the weak end where peers are clearly ahead (e.g. spreadsheets while 50%+ of peers run dedicated or partial platforms, no formal success measurement, or all three business-travel governance gaps).",
  gap: "Gap: a clear shortfall against peers (e.g. no AI use while 40%+ of peers pilot or run it, measuring success but not ROI, a leadership expectation with no matching investment, one or two business-travel governance gaps, or a strategy question rated 0 to 3 while 25%+ of peers rate it 6 or 7).",
  attention:
    "Attention: you are moving but behind peers (e.g. evaluating a platform, planning AI, a top pressure with no matching investment, or a strategy question rated 4 or 5 while 25%+ of peers rate it 6 or 7).",
}

export type PremiumExplainerId =
  | "filtersBar"
  | "gapsPanel"
  | "startHere"
  | "mmiBlock"
  | "pillarSnapshot"
  | "yoyTrends"
  | "themeOverview"
  | "breakdownSummary"
  | "communityAsk"
  | "communityFeed"
  | "communityArchive"

export interface PremiumExplainer {
  title: string
  body: string
}

export const PREMIUM_EXPLAINERS: Record<PremiumExplainerId, PremiumExplainer> = {
  filtersBar: {
    title: "Who you're comparing against",
    body: "Each organization here is one verified Global Mobility, HR, or workforce leader describing their own program, contributed at a GME event or through the Global Workforce Deployment survey. The filters start on your own industry, region, and size, so you open on organizations like yours; reset them to see the whole market. Where a segment has fewer than 10 organizations on a question, we show the overall benchmark instead and say so; 'Limited sample' means read the figure as directional.",
  },
  gapsPanel: {
    title: "The only panel about you specifically",
    body: `This compares your own benchmark answers, the ones you gave at registration or in the survey, against leaders in your peer group, question by question. Severity reflects how far your answer sits from the peer norm. It does not follow the filters below; your peer group is fixed to organizations like yours. If this panel ever asks you to complete the benchmark and you already have, sign in with the email you registered with at a GME event.\n\n${SEVERITY_DEFINITION.critical}\n\n${SEVERITY_DEFINITION.gap}\n\n${SEVERITY_DEFINITION.attention}`,
  },
  startHere: {
    title: "The market in one line",
    body: "The whole benchmark's maturity picture before any filtering: where the market scores highest and lowest. Everything below this line can be cut to your segment; this line is the backdrop you are being compared against.",
  },
  mmiBlock: {
    title: "How the score works",
    body: `The Mobility Maturity Index scores every organization 0 to 100 from four things leaders told us directly: whether a Global Mobility strategy is defined, whether it is aligned to the business, whether scope is expected to grow, and technology and AI adoption. Your segment's score is the average across its organizations. It is the single number to take to your leadership: 'we score X, organizations like us score Y, the market scores Z' is a budget conversation starter, not a chart. ${bandScaleLabel}.`,
  },
  pillarSnapshot: {
    title: "What the tiles measure",
    body: "Each tile condenses one themed group of benchmark questions into a headline share, with the label under each tile saying exactly what is counted. 'Above' or 'below' the market means a gap of at least 2 points. Highlighted tiles are your segment's strongest and weakest areas, which is usually where the next conversation with your leadership starts.",
  },
  yoyTrends: {
    title: "How the trend is built",
    body: "Each card compares the 2025 wave with the 2026 wave on the same question, in percentage points. These cards open with the whole market; use the control above them to cut the trend to your segment. A fall is not automatically bad: read the direction against what the metric means. Both years' bases are shown because a trend is only as solid as its smaller year.",
  },
  themeOverview: {
    title: "What's inside each topic",
    body: "Each card is one theme of benchmark questions, with a headline figure from across the whole market and, when you have filters on, how many findings exist for your segment inside. Open a card to see how your peers answered, question by question. Your own registration or survey answers are part of charts like these, always aggregated and never identified.",
  },
  breakdownSummary: {
    title: "How this verdict is formed",
    body: "This line compares your segment with the market only on questions where a higher figure clearly means more (adoption, capability, support), and only mentions gaps of 10 points or more. Smaller differences are visible on the cards themselves.",
  },
  communityAsk: {
    title: "Your question, live in seconds",
    body: "Post the question you would ask a room of mobility leaders, with your own answer options. It goes live to members instantly and runs for 30 days. You are credited only as ‘a member’, with your industry. One live question per member at a time.",
  },
  communityFeed: {
    title: "Who’s answering",
    body: "Each card is a question asked by a verified corporate member. Answer with one tap to see the live results. Results unlock once 10 leaders have answered, and nobody’s answer is ever identified. Vendor accounts cannot see or answer anything here.",
  },
  communityArchive: {
    title: "What happens to closed questions",
    body: "Questions close 30 days after posting and their final results live here.",
  },
}
