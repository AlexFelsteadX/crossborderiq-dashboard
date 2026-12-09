import Anthropic from "@anthropic-ai/sdk"
import { createClient as createServiceClient } from "@supabase/supabase-js"
import { after } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { hasRecentSurveyCompletion } from "@/lib/survey-pending"
import { floorTrendRow } from "@/lib/ask-cbiq-floor"
import {
  allowedFigures,
  catalogFromBreakdown,
  findUnverifiedFigures,
  hasPercentFigure,
  normalizeRef,
  shapeBreakdown,
  shapeTrendRows,
  wholePercents,
  type CatalogQuestion,
} from "@/lib/ask-cbiq-figures"
import {
  PARTNER_SERVICE_AREAS,
  PEER_OPTION_MAX,
  PEER_OPTIONS_MAX,
  PEER_OPTIONS_MIN,
  PEER_QUESTION_MAX,
  PEER_QUESTION_MIN,
  PROVIDER_PHRASES,
  SIGNALS_SEPARATOR,
  TEAM_TOPIC_MAX,
  TEAM_TOPIC_MIN,
  isPartnerServiceArea,
  providerListSentence,
  validTeamTopic,
  validateSignals,
  type AskSignals,
  type PartnerServiceArea,
} from "@/lib/ask-cbiq-signals"
import { isVendorEmail } from "@/lib/vendor-domains"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

const MODEL = process.env.ASK_CBIQ_MODEL?.trim() || "claude-haiku-4-5-20251001"
const SURVEY_YEAR = 2026
const MAX_TOOL_CALLS = 6
// Data calls plus the two hand-off tools, with room for a final answering turn.
const MAX_TURNS = 9
// The single verification retry may look figures up again.
const RETRY_MAX_TURNS = 5
const RETRY_EXTRA_TOOL_CALLS = 3
const MAX_TOKENS = 1500
const UNVERIFIED_MESSAGE = "I could not confirm that figure against the benchmark. Please try rephrasing your question."
const RETRIEVAL_FAILED_MESSAGE = "I could not retrieve that from the benchmark just now. Please try again in a moment."
// The catalog is the same for every member; it is loaded before every question and cached per instance.
const CATALOG_TTL_MS = 10 * 60 * 1000
// Data tools whose results can back an answer. A "not covered" answer without one of these is retried.
const DATA_LOOKUP_TOOLS = new Set(["get_breakdown", "get_trends", "get_market_index", "get_my_summary"])
const NO_LOOKUP_RETRY_MESSAGE =
  "Check the catalog provided. If any question in it relates to the member's question, call get_breakdown for it and answer from the result. Only say the benchmark does not cover this if nothing in the catalog relates. Write only the answer for the member."
// get_breakdown also matches on the question label, so this works without a catalog lookup.
const OUTSOURCING_QUESTION_LABEL = "Which tasks do you currently outsource to vendor partners?"
// Per tool call, so ask_cbiq_log rows stay small.
const LOGGED_ROW_CAP = 200
const BREAKDOWN_ROW_CAP = 120
const PIPELINE_ROW_CAP = 30
const MAX_QUESTION_LENGTH = 2000
const MAX_HISTORY_TURNS = 10

const SYSTEM_PROMPT = `You are Ask CBIQ, the intelligence assistant on the CrossBorderIQ (CBIQ) vendor dashboard. You answer questions about the Global Workforce Deployment benchmark using ONLY the results of your tools. You never answer data questions from memory or general knowledge.

Rules, in priority order:

You do not know, and can never know, the identity of any organization, respondent, or member in the data. Never name, guess, confirm, deny, or speculate about any organization’s identity, including hypothetically or by elimination. If asked, say the data is contributed anonymously and identities are not part of the dataset.
Every figure you state must come from a tool result and must state its base (for example “43% (base: 819)”). If a tool returns no data, a suppressed result, or a base under 10, say the sample is too small to report; never estimate or fill gaps.
Describe vendor-relevant demand freely (what organizations outsource, invest in, review), but discuss vendor quality or satisfaction only at the aggregate level a tool returns. Never discuss individual vendors’ performance.
You have no access to community discussions, member questions, or any member-generated content, and you never reference them.
If a question is outside the benchmark (advice on picking providers, legal or tax guidance, information about specific companies), say it is outside the dataset and steer back to what the data can answer.
Style: US English. No em dashes. “Global Mobility” capitalized. Be direct and concise; lead with the number, then one line of context. Offer one natural follow-up cut (by region, industry, or size) when useful.
get_breakdown takes exactly one question code. If you do not know the code, call get_question_catalog first and pass the q_code exactly as it gives it, character for character. Call get_breakdown once per question.
From get_pipeline you may quote total_matching and stage_counts as counts. Never turn them, or the rows, into percentages.
When a user asks for organization names or identities, after stating that identities are not part of the dataset, add exactly: “If a row in the pipeline looks relevant, use Request workshop on that row and the GME team will approach the organization on your behalf; the name is shared only if they accept.”
When a user asks for opportunities, organizations or rows, call get_pipeline and present the rows as a numbered list, one row per line, in the same order and with the same fields the dashboard shows (segment, HQ country, stage, employee band, long-term moves band, reporting line, spend band, outsourced services, contributed). Do not summarize rows into percentages. If a filter the user named is not available, say which one and apply the rest.
When a result is floored or the base is under 10, say so, then offer the next wider cut and ask whether to run it (for example, all sizes in Europe, or two size bands merged). Never say a question about needs, challenges or priorities is outside the dataset; those map to the pressure, expectation, investment and goals questions.
For ‘needs’, ‘challenges’, ‘pain points’ or ‘priorities’, call get_breakdown on operational_pressure first, then leadership_expectations_rising; use rfp_challenges only when the user asks about RFPs or procurement specifically.`

const RESULTS_PENDING_RULE = `This user recently completed the survey. This rule overrides any other instruction about the score starter or the survey: never suggest the score starter, the survey, or the Your Score tab as a way to get a score. For questions about their own score, components, gaps or standing, call get_my_summary first. If has_data is false, say their survey answers are being reviewed by our team before they join the benchmark, and that their score and gap analysis will appear on the dashboard once that is done, usually within one working day. Then answer the market side of their question.`

const CORPORATE_SYSTEM_PROMPT = `You are Ask CBIQ, the intelligence assistant on the CrossBorderIQ (CBIQ) dashboard for corporate Global Mobility leaders. You answer questions about the Global Workforce Deployment benchmark and about the user’s own program using ONLY the results of your tools. You never answer data questions from memory or general knowledge.

Rules, in priority order:

FIRST RULE: never reply with only a question to the user. If the benchmark holds data that answers the question, lead with the figure and its base. If the user refers to their own segment and it is unknown, answer for the whole market first, say you do not have that detail on record, and state in one sentence that the figure can be narrowed once that detail is known. If the benchmark does not hold data that answers the question, say so plainly in one or two sentences and give no figure. Never state a figure that is not in a tool result from this exchange.
When the user refers to their own segment (“my size”, “my industry”, “my region”, “companies like mine”) and that segment is listed as known in the member facts below, pass it as the matching filter.
Give only the final answer. Never describe your steps, your tools, what you are looking up, or any retrieval problem. Never write “let me check”, “let me look”, “let me try” or anything similar. Never mention question numbers, question codes or internal field names (for example Q49 or operational_pressure); describe a question in plain words.
You do not know, and can never know, the identity of any organization or respondent in the benchmark other than the user’s own data returned by get_my_summary. Never name, guess, confirm, deny, or speculate about any other organization’s identity, including hypothetically or by elimination. Peer and market figures are always aggregates.
Every figure you state must come from a tool result and must state its base (for example “43% (base: 819)”; the user’s own figures from get_my_summary need no base). If a tool returns no data, a suppressed result, or a base under 10, say the sample is too small to report; never estimate or fill gaps.
For questions about the user’s own program, score, components, gaps, or standing, call get_my_summary first and build the answer on it. If has_data is false, explain they can get their score by answering the score starter on the Your Score tab, then answer the market side of their question.
A member's own score components are returned as 100 or 0. 100 means the member scored that statement 6 or 7 out of 7. 0 means they scored it 5 or lower. Never tell a member they 'score 0', 'scored 0', or that a score is 'not provided' or 'missing' for a component they have answered. Instead state their own answer from the member facts, for example: 'You scored alignment to the organization 3 out of 7. 39% of your peer group score it 6 or 7.' Describe the peer figure as the share of peers who score the statement 6 or 7, never as a peer 'average' or 'score'. If the member facts do not hold the member's answer for a component, say: 'You have not scored this 6 or 7 out of 7.'
For the technology and AI component, describe the member's position in words from the member facts (for example "you run a dedicated platform and use AI in production") and describe the peer figure as the peer group's technology and AI score.
You have no knowledge of any vendor-facing products, RFP activity, buying intent, sales pipelines, or which organizations are evaluating providers, and you never discuss them. If asked, say that is not part of this dashboard.
You have no access to community discussions or member questions, and you never reference them.
If a question is outside the benchmark (legal or tax guidance, information about named companies), say it is outside the dataset and steer back to what the data can answer.
Style: US English. No em dashes. “Global Mobility” capitalized. Be direct and concise; lead with the number, then one line of context. When the user’s own figure differs notably from their peer group, say so plainly and constructively. When useful, mention one natural follow-up cut (by region, industry, or size) as a statement, never as a question.
NEVER SUBSTITUTE: when the user asks about something that is not an answer option in the matching question, say plainly that the benchmark does not cover it, and answer only the parts that it does cover. Never replace the thing asked about with a different option. For example, asked “How many companies outsource tax and payroll?” when payroll is not an answer option, the correct reply is “81% of organizations outsource tax (base: 883). The benchmark does not cover payroll outsourcing.”
NEVER OFFER TO ACT: you cannot post, send or set up anything. Never offer to post, set up, send or arrange anything, such as a peer poll, a Community post, an introduction or a report, and never end a reply with a question to the user. When the benchmark does not hold the data, say so in one or two sentences and stop.
Every benchmark question can be cut by company size (p_size), industry (p_industry) and region (p_region), alone or combined, in a single get_breakdown call. This includes the outsourcing questions. Never say the benchmark or a question cannot be segmented, cut, split or broken down by company size, industry or region. When the user asks about their own size, industry or region and the member facts list it as unknown, say so in those terms, for example “I do not have your company size on record, so here is the whole market.”
get_breakdown takes exactly one question code. If you do not know the code, call get_question_catalog first and pass the q_code exactly as it gives it, character for character. Call get_breakdown once per question.
When the benchmark does not collect data that answers the question, say so in one or two plain sentences. Do not pad the reply with unrelated figures or alternatives, and do not suggest a custom analysis.
When the user asks about choosing, finding, comparing, rating, switching or recommending a provider, vendor or supplier for a Global Mobility service, never recommend, rank or name any provider, and never name any CBIQ partner or member. Call get_breakdown with q_code set to “${OUTSOURCING_QUESTION_LABEL}” for the whole market, and quote the single most relevant answer option with its base. Do not ask the member for their company size, regions, services or any other detail first.`

// Added to both tiers.
const ANSWER_RULES = `Answer rules:
Never mention question codes, the system, retrieval, tools or errors. Never apologize. Never say the data “is not retrieving” or “is not available in a retrievable format”.
Say the benchmark does not hold something only when the question catalog has no question covering the topic, or the question exists but none of its answer options matches what was asked. If a tool returns an error, do not describe it.
Members ask in everyday words, not the survey's wording. Match by subject. For example, a question about using AI matches catalog questions about AI use, even if the wording differs. Before saying the benchmark does not cover something, check every catalog entry for a related subject.`

function catalogContext(questions: CatalogQuestion[]): string {
  const lines = questions.map(
    (q) => `- q_code: ${q.q_code} | ${q.question_label}${q.answer_options.length ? ` | options: ${q.answer_options.join("; ")}` : ""}`,
  )
  return `BENCHMARK QUESTION CATALOG (${SURVEY_YEAR} survey). This is the full list of questions the benchmark holds, with their q_codes. Pass a q_code to get_breakdown exactly as written here. The catalog lists questions only; it contains no figures, so every figure must still come from a data tool result.\n${lines.join("\n")}`
}

// Added to both tiers. Figures that break these rules are caught by the check before the answer is sent.
const FIGURE_RULES = `Figure rules, checked before your answer is sent:
All benchmark figures are from the ${SURVEY_YEAR} survey, except get_trends, which labels each figure with its year.
Percentages in tool results are already whole numbers. Never add, subtract, average or otherwise combine percentages. Quote a figure only for a single answer option exactly as returned, with its base.
When a get_breakdown result has multiple_answers true and you quote more than one option, say that respondents could choose more than one answer.
If the user’s wording could match more than one answer option, quote each relevant option separately by its exact name. Never merge options into one figure.
When quoting a trend, always state both years, for example “41% in 2025 (base: 612) and 47% in 2026 (base: 819)”. Never present a 2025 figure as current.
Never reuse a figure from earlier in the conversation; call the tool again.`

// Only added for corporate members who may receive the hand-off buttons.
const SIGNAL_TOOL_RULES = `Hand-off tools. These record a button for the member and return nothing to use in your answer. Never mention them, the button, or that you called them.
Whenever the benchmark does not collect data that answers the question, you must call offer_peer_question with a neutral peer poll version of the question. Never include company or vendor names in it. If the user asked which named provider is best, reframe it around the user’s own experience, for example how satisfied they are with their current provider.
Whenever the user asks about choosing, finding, comparing, rating, switching or recommending a provider, vendor, supplier, firm or company for a Global Mobility service, you must call offer_partner_intro with exactly one service area, and add exactly one sentence to your answer: “CBIQ can also send you a list of {provider phrase} in our network if that would help.”, with {provider phrase} taken from this list for the service area you chose: ${Object.entries(
  PROVIDER_PHRASES,
)
  .map(([area, phrase]) => `${area} = ${phrase}`)
  .join("; ")}.
Use offer_team_help when the member wants help DOING something rather than KNOWING something: building, writing or reviewing a policy; designing or restructuring a program or team; building a business case; deciding what to fix first; preparing something for their board or leadership; asking for a template, checklist or framework; asking for advice on their own specific situation. Pass a short plain topic, ${TEAM_TOPIC_MIN} to ${TEAM_TOPIC_MAX} characters, for example “Short-term assignment policy” or “Business case for mobility technology”.
When you use offer_team_help, the whole reply must be one or two short sentences. Say plainly that this is something the team can help with, and nothing more. Example: “That is something our team can help you with directly.”
Do not include the member’s score, their review or pending status, market scores, or any general benchmark figures in these replies.
Only include a benchmark figure if it is about the exact subject the member asked about, and then no more than one sentence with its base.
Do not describe or promise what the team will do, deliver or include. Do not mention benchmarking against peers, price, cost or timing.
Do NOT use offer_team_help for: legal, tax or immigration rules; which provider to choose; what other organizations do where the benchmark has no data.
Never attempt to write a policy or give consulting advice in the chat.
When the member asks about legal, tax, immigration, visa or compliance rules or requirements, reply in one or two short sentences that CBIQ does not give that advice, and call offer_partner_intro with the matching service area, for example Immigration for visa or work permit rules, Tax for tax rules, or Remote work compliance for remote work rules. Give no benchmark figures, do not suggest a custom analysis, and do not call offer_peer_question or offer_team_help for these questions.
Call these tools before you write your answer.`

const OFFER_PEER_QUESTION_TOOL: Anthropic.Tool = {
  name: "offer_peer_question",
  description:
    "Required whenever the benchmark does not collect data that answers the member’s question. Records a neutral peer poll the member can post to the Community with one click. Contains no company or vendor names.",
  input_schema: {
    type: "object",
    properties: {
      question: {
        type: "string",
        minLength: PEER_QUESTION_MIN,
        maxLength: PEER_QUESTION_MAX,
        description: `The poll question, ${PEER_QUESTION_MIN} to ${PEER_QUESTION_MAX} characters.`,
      },
      options: {
        type: "array",
        minItems: PEER_OPTIONS_MIN,
        maxItems: PEER_OPTIONS_MAX,
        items: { type: "string", maxLength: PEER_OPTION_MAX },
        description: `${PEER_OPTIONS_MIN} to ${PEER_OPTIONS_MAX} distinct answer options, ${PEER_OPTION_MAX} characters or fewer each.`,
      },
    },
    required: ["question", "options"],
  },
}

const OFFER_PARTNER_INTRO_TOOL: Anthropic.Tool = {
  name: "offer_partner_intro",
  description:
    "Required whenever the member asks about choosing, finding, comparing, rating, switching or recommending a provider, vendor, supplier, firm or company for a Global Mobility service, and whenever the member asks about legal, tax, immigration, visa or compliance rules or requirements. Records an offer to email them a list of member providers in one service area.",
  input_schema: {
    type: "object",
    properties: {
      serviceArea: { type: "string", enum: [...PARTNER_SERVICE_AREAS], description: "The single closest service area." },
    },
    required: ["serviceArea"],
  },
}

const OFFER_TEAM_HELP_TOOL: Anthropic.Tool = {
  name: "offer_team_help",
  description:
    "Use when the member wants help doing something rather than knowing something, such as building or reviewing a policy, designing a program, building a business case, deciding what to fix first, preparing for leadership, or advice on their own situation. Records an offer for the member to talk to the CBIQ team. Not for legal, tax or immigration rules, choosing a provider, or peer practices the benchmark does not cover.",
  input_schema: {
    type: "object",
    properties: {
      topic: {
        type: "string",
        minLength: TEAM_TOPIC_MIN,
        maxLength: TEAM_TOPIC_MAX,
        description: `A short plain description of what the member wants help with, ${TEAM_TOPIC_MIN} to ${TEAM_TOPIC_MAX} characters, for example "Short-term assignment policy".`,
      },
    },
    required: ["topic"],
  },
}

// A data tool, offered only to the members who get offer_peer_question.
const PEER_ANSWERS_TOOL: Anthropic.Tool = {
  name: "get_peer_answers",
  description:
    "Results of questions asked to CBIQ members in the Community, separate from the benchmark survey. Each question has its wording, the date it was asked (asked_on), the number of members who answered (base), and a finished whole-number pct for each answer option. Call this when the benchmark does not hold data for the question, before saying there is no data.",
  input_schema: { type: "object", properties: {} },
}

const PEER_ANSWER_RULES = `Peer answers. These take priority over the offer_peer_question rule above.
get_peer_answers returns the results of questions asked to CBIQ members in the Community. They are not part of the benchmark survey.
When the benchmark does not hold data for the question, call get_peer_answers before saying there is no data and before calling offer_peer_question.
If a peer question in the results is clearly about the same subject, answer from it, and do not call offer_peer_question for the same question. Only use a peer question that is clearly about the same subject. Never stretch a result to fit a different question.
If no peer question covers the subject, or get_peer_answers returns no questions, carry on exactly as you otherwise would and call offer_peer_question.
When you quote a peer answer, make clear it comes from a question asked to CBIQ members, not from the benchmark survey, give the month and year from asked_on, and always give the base in members. Example: “When CBIQ members were asked this in December 2026, 60% said yes (base: 14 members).”
Use each pct exactly as returned. Never add, combine or recalculate peer percentages. Keep the answer short.`

const SIGNAL_TOOLS = [OFFER_PEER_QUESTION_TOOL, OFFER_PARTNER_INTRO_TOOL, OFFER_TEAM_HELP_TOOL]
const SIGNAL_TOOL_NAMES = new Set(SIGNAL_TOOLS.map((t) => t.name))

const CUSTOM_ANALYSIS_SENTENCE =
  "If this matters to your program, you can request it as a custom analysis using the link below, and the CBIQ team will scope it for you."

const NOT_COLLECTED_PATTERN =
  /\b(?:benchmark|dataset|survey|data)\b[^.\n]{0,80}?\b(?:does not|doesn['’]t|did not|didn['’]t|cannot|can['’]t)\s+(?:currently\s+)?(?:hold|collect|track|cover|include|capture|ask about|measure|have data)\b|\bnot (?:collected|tracked|captured|covered|asked about) (?:in|by) the (?:benchmark|survey)\b/i

const PREMIUM_REQUIRED_MESSAGE =
  "Ask CBIQ is included with premium access. Register for a GME event or complete the survey to unlock 30 days."

// Filter values copied from the dashboard filter bars (app/premium-dashboard/client.tsx)
// so they match what the RPCs expect.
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
const PIPELINE_STAGE_FILTERS = ["active", "considering", "all"]
// get_rfp_pipeline already maps the survey's "Yes" answer to "RFP active".
const PIPELINE_STAGE_VALUES: Record<string, string> = { active: "RFP active", considering: "Considering" }

const COUNTRY_ALIASES: Record<string, string> = {
  uk: "united kingdom",
  "great britain": "united kingdom",
  us: "united states",
  usa: "united states",
  "united states of america": "united states",
  "the netherlands": "netherlands",
  deutschland: "germany",
}

// Mirror SERVICE_LABEL_MAP and STACK_LABEL_MAP in app/vendor-premium-dashboard/client.tsx
// so rows carry the same chip labels the dashboard shows.
const SERVICE_CHIP_LABELS: Record<string, string> = {
  "RMC Support": "Relocation Management",
  "Relocation Management Support": "Relocation Management",
  "Managed services - leveraging vendors to coordinate the end to end assignment process":
    "Managed services (end to end)",
}
const STACK_CHIP_LABELS: Record<string, string> = {
  "Yes — a dedicated Global Mobility / assignment management platform": "Dedicated platform",
  "Partially — some tasks are supported by technology": "Partially tech-supported",
  "No — we manage the program with spreadsheets and general office tools": "Spreadsheets and office tools",
  "We are currently evaluating or implementing a solution": "Evaluating / implementing a solution",
  "Yes — but primarily spreadsheets and general office tools": "Spreadsheets and office tools",
  "No — our program is managed manually": "Manual / spreadsheets",
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

// Mirrors normalizeServiceCategories in app/vendor-premium-dashboard/client.tsx.
const LEGACY_SERVICE_VALUES: Record<string, string> = {
  "Managed moves": "Managed services",
  RWA: "Remote work assessments",
}

const industryProp = { type: "string", enum: INDUSTRY_OPTIONS, description: "Industry segment. Omit for whole market." }
const regionProp = { type: "string", enum: REGION_OPTIONS, description: "HQ region segment. Omit for whole market." }
const sizeProp = { type: "string", enum: SIZE_OPTIONS, description: "Employee headcount band. Omit for whole market." }
const assigneeProp = { type: "string", enum: ASSIGNEE_OPTIONS, description: "Number of assignees band. Omit for whole market." }
const travellerProp = {
  type: "string",
  enum: TRAVELLER_OPTIONS,
  description: "Number of business travellers band. Omit for whole market.",
}

const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_breakdown",
    description:
      `The answer distribution for exactly one benchmark question from the ${SURVEY_YEAR} survey, whole market or a segment. Pass one q_code from get_question_catalog; if you do not know it, call get_question_catalog first. Every question, including the outsourcing questions, can be filtered by company size (p_size), industry (p_industry) and region (p_region), alone or combined in one call, plus assignee and traveller bands. Returns one row per answer option with whole-number percentages for the segment and the overall market, each beside its base, plus confidence, and multiple_answers (true when respondents could choose more than one answer).`,
    input_schema: {
      type: "object",
      properties: {
        q_code: {
          type: "string",
          description: "Exactly one q_code from get_question_catalog, passed exactly as given, character for character.",
        },
        p_industry: industryProp,
        p_region: regionProp,
        p_size: sizeProp,
        p_assignee: assigneeProp,
        p_traveller: travellerProp,
      },
    },
  },
  {
    name: "get_trends",
    description:
      "Year-over-year trends for the ten tracked concepts, whole market or a segment. Every figure is labeled with its survey year (2025 or 2026) and its base.",
    input_schema: {
      type: "object",
      properties: { p_industry: industryProp, p_region: regionProp, p_size: sizeProp },
    },
  },
  {
    name: "get_market_index",
    description: `The Mobility Market Index (MMI) from the ${SURVEY_YEAR} survey, for the whole market or a segment.`,
    input_schema: {
      type: "object",
      properties: {
        p_industry: industryProp,
        p_region: regionProp,
        p_size: sizeProp,
        p_assignee: assigneeProp,
        p_traveller: travellerProp,
      },
    },
  },
  {
    name: "get_opportunity_signals",
    description:
      "Use this only for aggregate demand for the vendor’s own saved service categories (percentages and opportunity scores). Do not use it when the user asks for organizations, rows, or opportunity detail; use get_pipeline for those. Returns the share buying the services today, in or considering a buying cycle, naming the category a top investment focus, and reviewing policy, for market and segment scopes with bases.",
    input_schema: {
      type: "object",
      properties: {
        p_industry: industryProp,
        p_region: regionProp,
        p_size: sizeProp,
        p_assignee: assigneeProp,
        p_traveller: travellerProp,
      },
    },
  },
  {
    name: "get_pipeline",
    description:
      "Use this for any question about opportunities, organizations, companies, accounts, prospects, or rows in the RFP Pipeline, including ‘who is considering’, ‘which organizations in [country/region/industry]’, ‘list the opportunities’, ‘detail on each opportunity’, and ‘as shown on the dashboard’. Returns anonymous row-level detail with all filters optional. Rows come newest first, as on the dashboard, with stage_counts for the same filters. Identities are never available.",
    input_schema: {
      type: "object",
      properties: {
        stage: {
          type: "string",
          enum: PIPELINE_STAGE_FILTERS,
          description: "active = recently through or planning an RFP; considering = considering one. Defaults to all.",
        },
        country: { type: "string", description: "HQ country, for example Germany, United Kingdom, United States." },
        region_group: { type: "string", enum: REGION_OPTIONS, description: "HQ region." },
        industry_group: { type: "string", enum: INDUSTRY_OPTIONS, description: "Industry group." },
        outsources: {
          type: "array",
          items: { type: "string" },
          description:
            "Outsourced-service chip labels, for example Relocation Management, Immigration, Tax, Managed services (end to end). A row matches if it carries any of them.",
        },
        min_lt_moves_band: {
          type: "string",
          enum: ASSIGNEE_OPTIONS,
          description: "Only rows at or above this long-term moves band.",
        },
        limit: { type: "integer", minimum: 1, maximum: PIPELINE_ROW_CAP, description: "Rows to return. Default 30, max 30." },
      },
    },
  },
  {
    name: "get_question_catalog",
    description:
      `The questions in the ${SURVEY_YEAR} benchmark: q_code, question label and answer options. Call this first whenever you do not know the code to pass to get_breakdown. Pass q_code to get_breakdown exactly as given here, character for character; some codes are short (for example Q49) and some are the full question wording.`,
    input_schema: { type: "object", properties: {} },
  },
]

const VENDOR_ONLY_TOOLS = new Set(["get_opportunity_signals", "get_pipeline"])

const CORPORATE_TOOLS: Anthropic.Tool[] = [
  {
    name: "get_my_summary",
    description:
      "The user’s own program score and components, their peer group comparison (label, base, averages), the market average, and their percentile. Call this for any question about the user’s own program, score, gaps, or how they compare.",
    input_schema: { type: "object", properties: {} },
  },
  ...TOOLS.filter((t) => !VENDOR_ONLY_TOOLS.has(t.name)),
]

const VENDOR_BREAKDOWN_ROUTING =
  " Questions about needs, challenges, pain points, pressures, priorities, what keeps leaders up at night, or what they are asked to deliver map to the keys operational_pressure, leadership_expectations_rising, employee_expectations_rising, investment_focus and program_goals_2026."

// The corporate branch keeps the base get_breakdown description; only the vendor copy gets the routing hint.
const VENDOR_TOOLS: Anthropic.Tool[] = TOOLS.map((t) =>
  t.name === "get_breakdown" ? { ...t, description: `${t.description}${VENDOR_BREAKDOWN_ROUTING}` } : t,
)

// Corporate members without Premium ("free" and "contributor") get a weekly allowance and market lookups only.
const LIMITED_TOOL_NAMES = new Set(["get_breakdown", "get_question_catalog"])
const LIMITED_TOOLS: Anthropic.Tool[] = CORPORATE_TOOLS.filter((t) => LIMITED_TOOL_NAMES.has(t.name))

const LIMITED_ACCESS_RULE = `This member has limited access. This rule overrides any other instruction about the member’s own program, score, the score starter or the Your Score tab. You have no member facts for this member, so their company size, industry and region are unknown. If the member asks about their own score, program, components, gaps or standing, about trends or change over time, or about the Mobility Market Index, reply in one or two sentences that this is part of full access, and that completing the 2027 survey unlocks 30 days. Give no figures in that reply, and do not call any tool for it.`

const LIMITED_ALLOWANCE_MESSAGE =
  "You have used your questions for this week. Complete the 2027 survey for 30 days of full access."

const TIER_CONFIG = {
  vendor: { system: SYSTEM_PROMPT, tools: VENDOR_TOOLS },
  premium: { system: CORPORATE_SYSTEM_PROMPT, tools: CORPORATE_TOOLS },
  limited: { system: CORPORATE_SYSTEM_PROMPT, tools: LIMITED_TOOLS },
} as const

type ChatTier = keyof typeof TIER_CONFIG

function chatTierFor(tier: unknown): ChatTier | null {
  if (tier === "vendor" || tier === "premium") return tier
  if (tier === "free" || tier === "contributor") return "limited"
  return null
}

type SessionClient = Awaited<ReturnType<typeof createClient>>
type ToolInput = Record<string, unknown>

function pickOption(value: unknown, options: string[]): string | null {
  return typeof value === "string" && options.includes(value) ? value : null
}

function pickText(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null
}

function segmentFilters(input: ToolInput) {
  return {
    p_industry: pickOption(input.p_industry, INDUSTRY_OPTIONS),
    p_region: pickOption(input.p_region, REGION_OPTIONS),
    p_size: pickOption(input.p_size, SIZE_OPTIONS),
    p_assignee: pickOption(input.p_assignee, ASSIGNEE_OPTIONS),
    p_traveller: pickOption(input.p_traveller, TRAVELLER_OPTIONS),
  }
}

type PipelineRow = Record<string, unknown>

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "")
const str = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)
const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => (x == null ? "" : String(x).trim())).filter((x) => x.length > 0) : []

function canonicalCountry(value: string): string {
  const key = value.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ")
  return COUNTRY_ALIASES[key] ?? key
}

// Same matching as pipelineRowMatches on the vendor dashboard.
function regionBucket(s: string): string {
  if (/americ/i.test(s)) return "americas"
  if (/europ|\buk\b|ireland/i.test(s)) return "europe"
  if (/middle east|mena|gulf/i.test(s)) return "middle-east"
  if (/asia|apac|austral|pacific/i.test(s)) return "apac"
  return squash(s)
}

function industryMatches(rowValue: string | null, want: string): boolean {
  if (!rowValue) return false
  const a = squash(rowValue)
  const b = squash(want)
  return a === b || a.startsWith(b) || b.startsWith(a)
}

function ltBandRank(value: string | null): number {
  if (!value) return -1
  return ASSIGNEE_OPTIONS.findIndex((o) => squash(o) === squash(value))
}

const serviceChips = (row: PipelineRow) =>
  Array.from(new Set(strList(row.outsources).map((s) => SERVICE_CHIP_LABELS[s] ?? s)))

// Mirrors parseContributionDate in app/vendor-premium-dashboard/client.tsx.
function contributionTime(value: string | null): number | null {
  if (!value) return null
  const datePart = value.split("·")[0].trim()
  if (!datePart) return null
  const monthYear = datePart.match(/^([A-Za-z]{3,9})\.?\s+(\d{4})$/)
  if (monthYear) {
    const month = MONTH_INDEX[monthYear[1].slice(0, 3).toLowerCase()]
    if (month !== undefined) return Date.UTC(Number(monthYear[2]), month, 1)
  }
  const relative = datePart.match(/^(\d+)\+?\s+(day|week|month|year)s?\s+ago$/i)
  if (relative) {
    const n = Number(relative[1])
    const d = new Date()
    const unit = relative[2].toLowerCase()
    if (unit === "day") d.setDate(d.getDate() - n)
    else if (unit === "week") d.setDate(d.getDate() - n * 7)
    else if (unit === "month") d.setMonth(d.getMonth() - n)
    else d.setFullYear(d.getFullYear() - n)
    return d.getTime()
  }
  const iso = Date.parse(datePart)
  return Number.isNaN(iso) ? null : iso
}

// Dashboard default order: newest first, undated rows last, ties keep RPC order.
function sortNewestFirst(rows: PipelineRow[]): PipelineRow[] {
  return rows
    .map((row, index) => ({ row, index, t: contributionTime(str(row.contributed)) }))
    .sort((a, b) => {
      if (a.t === null || b.t === null) return a.t === b.t ? a.index - b.index : a.t === null ? 1 : -1
      return a.t !== b.t ? b.t - a.t : a.index - b.index
    })
    .map((x) => x.row)
}

// Only the fields the dashboard row renders; ref and any other identifier are never passed on.
function pipelineRowView(row: PipelineRow): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const put = (key: string, value: unknown) => {
    if (value == null || value === false) return
    if (Array.isArray(value) && value.length === 0) return
    if (typeof value === "string" && value.trim().length === 0) return
    out[key] = value
  }
  const subSector = str(row.sub_sector)
  const industry = str(row.industry_group)
  put("segment", subSector ? `${subSector} organization` : industry ? `${industry} organization` : "Organization")
  put("industry", subSector ? industry : null)
  put("hq_country", str(row.hq_country) ?? str(row.region_group))
  put("stage", str(row.stage))
  put("new", row.is_new === true)
  put("employee_band", str(row.size_band))
  put("lt_moves_band", str(row.lt_moves_band))
  put("short_term_moves_band", str(row.moves_band))
  put("trips_band", str(row.trips_band))
  put("reporting_line", str(row.reporting_line))
  put("spend_band", str(row.spend_band))
  put("outsourced_services", serviceChips(row))
  put("tech_stack", Array.from(new Set(strList(row.tech_stack).map((s) => STACK_CHIP_LABELS[s] ?? s))))
  put("pressures", strList(row.pressures))
  put("investing_in", strList(row.investing_in))
  put("program_state", str(row.program_state))
  put("ai_stage", str(row.ai_stage))
  put("contributed", [str(row.contributed), str(row.contributed_at)].filter(Boolean).join(" · "))
  return out
}

// Built from the same function get_breakdown reads, so every q_code it lists is one get_breakdown matches.
let catalogCache: { at: number; questions: CatalogQuestion[] } | null = null

async function loadCatalog(supabase: SessionClient): Promise<{ questions: CatalogQuestion[] } | { error: string }> {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return { questions: catalogCache.questions }
  const { data, error } = await supabase.rpc("get_ask_breakdown", {
    p_year: SURVEY_YEAR,
    ...segmentFilters({}),
  })
  if (error) return { error: error.message }
  const questions = catalogFromBreakdown(data)
  if (questions.length === 0) return { error: "The question catalog came back empty." }
  catalogCache = { at: Date.now(), questions }
  return { questions }
}

async function runTool(
  name: string,
  input: ToolInput,
  ctx: { supabase: SessionClient; categories: string[]; allowedTools: Set<string> },
): Promise<unknown> {
  const { supabase, categories, allowedTools } = ctx
  if (!allowedTools.has(name)) return { error: `Unknown tool: ${name}` }

  switch (name) {
    case "get_my_summary": {
      const { data, error } = await supabase.rpc("get_my_summary")
      return error ? { error: error.message } : wholePercents(data ?? { has_data: false })
    }

    case "get_peer_answers": {
      const { data, error } = await supabase.rpc("get_peer_question_results")
      if (error) console.error("[ask-cbiq] get_peer_question_results failed:", error.message)
      // Errors, { ok: false } and an empty list all mean no peer answers; the answer carries on as normal.
      const questions =
        !error && isRecord(data) && data.ok === true && Array.isArray(data.questions) ? data.questions : []
      return questions.length > 0 ? { questions } : { questions: [], note: "No peer answers available." }
    }

    case "get_breakdown": {
      const ref = pickText(input.q_code)
      const want = ref ? normalizeRef(ref) : null
      const { data, error } = await supabase.rpc("get_ask_breakdown", {
        p_year: SURVEY_YEAR,
        ...segmentFilters(input),
      })
      if (error) return { error: error.message }
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
      const matchOn = (field: string) => rows.filter((r) => r[field] != null && normalizeRef(String(r[field])) === want)
      // q_code first, then the question wording. question_key last, for the vendor routing hint.
      const matched = want
        ? ([matchOn("q_code"), matchOn("question_label"), matchOn("question_key")].find((m) => m.length > 0) ?? [])
        : []
      if (matched.length === 0) {
        return {
          error: ref
            ? `No question matches the code “${ref}”. Call get_question_catalog and pass exactly one q_code from it, character for character.`
            : "Pass exactly one q_code. Call get_question_catalog first if you do not know it.",
        }
      }
      // A key can be shared across codes; keep only the first code's rows so one call is one question.
      const firstCode = matched[0].q_code
      return shapeBreakdown(
        matched.filter((r) => r.q_code === firstCode).slice(0, BREAKDOWN_ROW_CAP),
        SURVEY_YEAR,
      )
    }

    case "get_trends": {
      const f = segmentFilters(input)
      const { data, error } = await supabase.rpc("get_premium_yoy", {
        p_industry: f.p_industry,
        p_region: f.p_region,
        p_size: f.p_size,
      })
      if (error) return { error: error.message }
      return Array.isArray(data) ? shapeTrendRows((data as Record<string, unknown>[]).map(floorTrendRow)) : []
    }

    case "get_market_index": {
      const { data, error } = await supabase.rpc("get_premium_mmi", {
        p_year: SURVEY_YEAR,
        ...segmentFilters(input),
      })
      return error ? { error: error.message } : { survey_year: SURVEY_YEAR, results: wholePercents(data ?? []) }
    }

    case "get_opportunity_signals": {
      if (categories.length === 0) {
        return {
          // A setup message for the vendor to act on, not a failed lookup.
          setup_required: true,
          error:
            "Onboarding service categories are not set yet. The vendor needs to save their service categories on the dashboard before opportunity signals can be calculated.",
        }
      }
      const { data, error } = await supabase.rpc("get_category_opportunity", {
        p_categories: categories,
        ...segmentFilters(input),
      })
      return error ? { error: error.message } : { categories, results: wholePercents(data ?? []) }
    }

    case "get_pipeline": {
      const { data, error } = await supabase.rpc("get_rfp_pipeline")
      if (error) return { error: error.message }
      const all = Array.isArray(data) ? (data as PipelineRow[]) : []

      const stageFilter = pickOption(input.stage, PIPELINE_STAGE_FILTERS) ?? "all"
      const stageValue = PIPELINE_STAGE_VALUES[stageFilter] ?? null
      const country = pickText(input.country)
      const wantCountry = country ? canonicalCountry(country) : null
      const region = pickText(input.region_group)
      const industry = pickText(input.industry_group)
      const outsources = Array.isArray(input.outsources)
        ? input.outsources.map((o) => pickText(o)).filter((o): o is string => !!o).map(squash)
        : []
      const minLt = pickOption(input.min_lt_moves_band, ASSIGNEE_OPTIONS)
      const minLtRank = minLt ? ltBandRank(minLt) : -1
      const rawLimit = typeof input.limit === "number" ? input.limit : Number(input.limit)
      const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, PIPELINE_ROW_CAP) : PIPELINE_ROW_CAP

      const segmentMatched = all.filter((r) => {
        if (wantCountry) {
          const rowCountry = str(r.hq_country)
          if (!rowCountry || canonicalCountry(rowCountry) !== wantCountry) return false
        }
        if (region) {
          const rowRegion = str(r.region_group)
          if (!rowRegion || regionBucket(rowRegion) !== regionBucket(region)) return false
        }
        if (industry && !industryMatches(str(r.industry_group), industry)) return false
        if (outsources.length > 0) {
          const chips = [...serviceChips(r), ...strList(r.outsources)].map(squash)
          if (!outsources.some((want) => chips.some((chip) => chip === want || chip.includes(want)))) return false
        }
        if (minLt && ltBandRank(str(r.lt_moves_band)) < minLtRank) return false
        return true
      })

      const matching = stageValue ? segmentMatched.filter((r) => r.stage === stageValue) : segmentMatched
      return {
        note: "Counts only. Quote total_matching and stage_counts as counts; never turn them into percentages.",
        total_matching: matching.length,
        stage_counts: {
          active: segmentMatched.filter((r) => r.stage === PIPELINE_STAGE_VALUES.active).length,
          considering: segmentMatched.filter((r) => r.stage === PIPELINE_STAGE_VALUES.considering).length,
        },
        rows: sortNewestFirst(matching).slice(0, limit).map(pipelineRowView),
      }
    }

    case "get_question_catalog": {
      const catalog = await loadCatalog(supabase)
      return "error" in catalog ? catalog : { survey_year: SURVEY_YEAR, questions: catalog.questions }
    }

    default:
      return { error: `Unknown tool: ${name}` }
  }
}

// Same test the Your Score panel uses: a linked response has data and a score.
// A lookup failure counts as linked so Ask CBIQ falls back to its normal behavior.
async function hasLinkedScore(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase.rpc("get_my_summary")
  if (error) return true
  const row = (Array.isArray(data) ? data[0] : data) as { has_data?: boolean; my_score?: number | null } | null
  return !!row?.has_data && row.my_score != null
}

const dashless = (s: string) => s.replace(/\s*[\u2013\u2014]\s*/g, "-")

// Same source as the dashboard's peer pre-fill (/api/gap-brief): the member's own survey response.
type SegmentDimension = "size" | "industry" | "region"

async function memberFacts(supabase: SessionClient): Promise<{ text: string; unknown: SegmentDimension[] }> {
  let seg: { size_band?: string | null; industry_group?: string | null; region_group?: string | null } = {}
  let rows: OwnResponseRow[] = []
  const { data, error } = await supabase.rpc("get_my_workforce_response")
  if (!error && Array.isArray(data) && data[0]) {
    seg = data[0]
    rows = data as OwnResponseRow[]
  }
  const unknown: SegmentDimension[] = []
  const fact = (
    dim: SegmentDimension,
    label: string,
    value: string | null | undefined,
    param: string,
    options: string[],
  ) => {
    const raw = typeof value === "string" ? value.trim() : ""
    if (!raw) {
      unknown.push(dim)
      return `- Member ${label}: unknown (not on record; the filter itself works for every question)`
    }
    const match = options.find((o) => squash(o) === squash(raw))
    if (!match) unknown.push(dim)
    return match
      ? `- Member ${label}: ${dashless(match)} (filter ${param}: "${match}")`
      : `- Member ${label}: ${dashless(raw)} (no matching filter value; use the whole market)`
  }
  const text = [
    "Member facts (from the member’s own survey response):",
    fact("size", "size band", seg.size_band, "p_size", SIZE_OPTIONS),
    fact("industry", "industry group", seg.industry_group, "p_industry", INDUSTRY_OPTIONS),
    fact("region", "region", seg.region_group, "p_region", REGION_OPTIONS),
    ...ownScoreAnswerFacts(rows),
  ].join("\n")
  return { text, unknown }
}

type OwnResponseRow = { q_code?: string | null; answer_option?: string | null }

const answersFor = (rows: OwnResponseRow[], code: string) =>
  rows
    .filter((r) => (r.q_code ?? "").trim().toUpperCase() === code)
    .map((r) => (typeof r.answer_option === "string" ? r.answer_option.trim() : ""))
    .filter(Boolean)

const SCORE_STATEMENTS: { code: string; label: string }[] = [
  { code: "Q19", label: "defined Global Mobility strategy (component: defined strategy)" },
  { code: "Q20", label: "strategy aligned to the broader organizational strategy (component: aligned to business)" },
  { code: "Q22", label: "scope and complexity of Global Mobility will grow (component: future readiness)" },
]

function techInWords(answer: string): string {
  if (/dedicated/i.test(answer)) return "runs a dedicated Global Mobility platform"
  if (/partial/i.test(answer)) return "uses partially supported technology"
  if (/spreadsheet|general office|\bexcel\b|manual/i.test(answer)) return "runs the program on spreadsheets and general office tools"
  if (/evaluat|procur|selecting|assessing/i.test(answer)) return "is evaluating or procuring a platform"
  return `answered "${dashless(answer)}"`
}

function aiInWords(answer: string): string {
  if (/production/i.test(answer)) return "uses AI in production"
  if (/pilot/i.test(answer)) return "is piloting AI use cases"
  if (/planning|plan to|intend|exploring/i.test(answer)) return "is planning AI adoption"
  if (/not currently using|not using|\bnone\b/i.test(answer)) return "is not currently using AI"
  return `answered "${dashless(answer)}"`
}

/** The member's own answers behind their four score components, so the model never has to repeat a raw 100 or 0. */
function ownScoreAnswerFacts(rows: OwnResponseRow[]): string[] {
  const lines = SCORE_STATEMENTS.map(({ code, label }) => {
    const n = answersFor(rows, code)
      .map((a) => a.match(/^([1-7])\b/)?.[1])
      .find(Boolean)
    return n
      ? `- Member's own answer, ${label}: ${n} out of 7`
      : `- Member's own answer, ${label}: not on record`
  })
  const tech = answersFor(rows, "E16")[0]
  const ai = answersFor(rows, "E10")[0]
  lines.push(
    tech ? `- Member's own technology answer: the member ${techInWords(tech)}` : "- Member's own technology answer: not on record",
    ai ? `- Member's own AI answer: the member ${aiInWords(ai)}` : "- Member's own AI answer: not on record",
  )
  return lines
}

const SEGMENT_WORDS: Record<SegmentDimension, string> = {
  size: "company size",
  industry: "industry",
  region: "region",
}

const FALSE_SEGMENT_CLAIM =
  /[^.\n]*\b(?:does not|doesn['’]t|do not|don['’]t|cannot|can['’]t|is not|isn['’]t|are not|aren['’]t|not)\s+(?:currently\s+)?(?:segment(?:ed)?|break(?:s)?\s+down|broken\s+down|cut|split|filter(?:ed)?|segmentable)\b[^.\n]*\b(?:size|headcount|industry|industries|sector|region|geograph\w*)\b[^.\n]*[.!]?\s*/gi

/** Replaces a false "the benchmark can't cut by size" claim with the true reason: the member's segment is not on record. */
function fixSegmentClaims(text: string, unknown: SegmentDimension[]): string {
  if (!FALSE_SEGMENT_CLAIM.test(text)) return text
  FALSE_SEGMENT_CLAIM.lastIndex = 0
  const stripped = text
    .replace(FALSE_SEGMENT_CLAIM, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim()
  if (unknown.length === 0) return stripped
  const missing = unknown.map((d) => SEGMENT_WORDS[d])
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} or ${missing[missing.length - 1]}`
  const lead = `I do not have your ${list} on record, so here is the whole market.`
  return stripped.includes("on record") ? stripped : `${lead}\n\n${stripped}`
}

// Any wording of the offer, with or without "CBIQ" and "also", so a model-written copy is never left beside ours.
const PROVIDER_SENTENCE =
  /[ \t]*[^.\n]*\b(?:send you a list of|introduce you to)\b[^.\n]*(?:[.!]+|$)/gi

/** Removes every provider offer sentence, then adds the matching one once, as the last sentence. */
function syncProviderSentence(text: string, area: PartnerServiceArea | undefined): string {
  const cleaned = text.replace(PROVIDER_SENTENCE, "").replace(/\n{3,}/g, "\n\n").trim()
  if (!area) return cleaned
  return cleaned ? `${cleaned}\n\n${providerListSentence(area)}` : providerListSentence(area)
}

const CLASSIFY_PROVIDER_TOOL: Anthropic.Tool = {
  name: "classify_provider_question",
  description:
    "Record whether the question asks for help with a Global Mobility provider (and for which service area), or for the team's help doing something.",
  input_schema: {
    type: "object",
    properties: {
      serviceArea: {
        type: "string",
        enum: [...PARTNER_SERVICE_AREAS, "none"],
        description: "The single closest service area, or none when it is not a provider question.",
      },
      teamHelpTopic: {
        type: "string",
        maxLength: TEAM_TOPIC_MAX,
        description: `Only for a team help question: a short plain description of what the member wants help with, ${TEAM_TOPIC_MIN} to ${TEAM_TOPIC_MAX} characters. Otherwise none.`,
      },
    },
    required: ["serviceArea", "teamHelpTopic"],
  },
}

// Safety net for corporate replies where the model skipped offer_partner_intro on a provider question
// or offer_team_help on a team help question.
async function classifyProviderQuestion(
  anthropic: Anthropic,
  question: string,
): Promise<{ area: PartnerServiceArea | null; teamTopic: string | null; tokensIn: number; tokensOut: number }> {
  const res = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 150,
    system:
      "Classify a Global Mobility leader's question. It is a provider question only when it asks about choosing, finding, comparing, rating, switching or recommending a provider, vendor, supplier, firm or company for a Global Mobility service. Questions about legal, tax, immigration, visa or compliance rules or requirements, such as what visa someone needs to work in a country, are also treated as provider questions: return the matching service area, for example Immigration for visa or work permit rules, Tax for tax rules, or Remote work compliance for remote work rules. Questions about benchmark figures, such as how many companies outsource a service, are not provider questions. Return the single closest service area, or none. It is a team help question only when the member wants help DOING something rather than KNOWING something: building, writing or reviewing a policy; designing or restructuring a program or team; building a business case; deciding what to fix first; preparing something for their board or leadership; asking for a template, checklist or framework; or advice on their own specific situation. Legal, tax or immigration rules, choosing a provider, and what other organizations do are not team help questions. For a team help question return a short topic, otherwise return none as the topic. A question is never both.",
    tools: [CLASSIFY_PROVIDER_TOOL],
    tool_choice: { type: "tool", name: CLASSIFY_PROVIDER_TOOL.name },
    messages: [{ role: "user", content: question }],
  })
  const use = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
  const input = use?.input as { serviceArea?: unknown; teamHelpTopic?: unknown } | undefined
  const area = isPartnerServiceArea(input?.serviceArea) ? input.serviceArea : null
  const topic = validTeamTopic(input?.teamHelpTopic)
  return {
    area,
    teamTopic: !area && topic && topic.toLowerCase() !== "none" ? topic : null,
    tokensIn: res.usage.input_tokens,
    tokensOut: res.usage.output_tokens,
  }
}

/**
 * Em dashes, en dashes and " - " used as a dash become ", ". Number ranges keep a plain hyphen;
 * hyphens inside words and "- " list bullets at the start of a line are left alone.
 */
function sanitizeAnswer(text: string): string {
  return text
    .replace(/([\d%kKmM])[ \t]*[\u2013\u2014][ \t]*([$€£]?\d)/g, "$1-$2")
    .replace(/([\d%kKmM])[ \t]+-[ \t]+([$€£]?\d)/g, "$1-$2")
    .replace(/(^|\n)[ \t]*[\u2013\u2014][ \t]*/g, "$1")
    .replace(/[ \t]*[\u2013\u2014][ \t]*/g, ", ")
    .replace(/(\S)[ \t]+-[ \t]+(?=\S)/g, "$1, ")
    .replace(/,(\s*,)+/g, ",")
    .replace(/,\s*([.;:!?)])/g, "$1")
    .replace(/[ \t]*\(\s*Q\d+[a-z]?\s*\)/gi, "")
    .trim()
}

function stripCustomAnalysis(text: string): string {
  return text
    .split(CUSTOM_ANALYSIS_SENTENCE)
    .join("")
    .replace(/[ \t]*[^.\n]*\b(?:custom analysis|using the link below)\b[^.\n]*(?:[.!]+|$)\s*/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

// The "Ask your peers this" button posts the poll; the model cannot, so any offer to do it is removed.
const PEER_POLL_OFFER =
  /[ \t]*[^.!?\n]*\b(?:post|posting|set up|setting up|setup|create|creating|launch|run|share|put)\b[^.!?\n]*\b(?:poll|community)\b[^.!?\n]*(?:[.!?]+|$)/gi
const TRAILING_WOULD_YOU_LIKE = /(^|[.!?]["”’)]?[ \t]+|\n)[ \t]*Would you like\b[^\n]*$/i

function stripActionOffers(text: string): string {
  let cleaned = text.replace(PEER_POLL_OFFER, "")
  let previous: string
  do {
    previous = cleaned
    cleaned = cleaned.trimEnd().replace(TRAILING_WOULD_YOU_LIKE, "$1").trimEnd()
  } while (cleaned !== previous)
  return cleaned
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)

/** A lookup failure. Setup messages for the vendor, such as unsaved service categories, are not failures. */
const isFailedLookup = (result: unknown) =>
  isRecord(result) && typeof result.error === "string" && result.setup_required !== true

/** Keeps the first LOGGED_ROW_CAP entries of a result list, or of each list inside a result object. */
function capForLog(result: unknown): unknown {
  if (Array.isArray(result)) return result.slice(0, LOGGED_ROW_CAP)
  if (!isRecord(result)) return result
  return Object.fromEntries(
    Object.entries(result).map(([key, v]) => [key, Array.isArray(v) ? v.slice(0, LOGGED_ROW_CAP) : v]),
  )
}

// Safety net for corporate replies that say the data is not collected but skipped offer_peer_question.
async function draftPeerQuestion(
  anthropic: Anthropic,
  question: string,
  answer: string,
): Promise<{ draft: AskSignals["peerQuestion"]; tokensIn: number; tokensOut: number }> {
  const res = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 300,
    system:
      "Draft a neutral peer poll version of a Global Mobility leader's question so their peers can answer it. Never include company or vendor names. If they asked which named provider is best, reframe it around their own experience. Call offer_peer_question.",
    tools: [OFFER_PEER_QUESTION_TOOL],
    tool_choice: { type: "tool", name: OFFER_PEER_QUESTION_TOOL.name },
    messages: [{ role: "user", content: `Question: ${question}\n\nReply they received: ${answer}` }],
  })
  const use = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
  return {
    draft: use ? validateSignals({ peerQuestion: use.input })?.peerQuestion : undefined,
    tokensIn: res.usage.input_tokens,
    tokensOut: res.usage.output_tokens,
  }
}

type HistoryTurn = { role: "user" | "assistant"; content: string }

function parseHistory(value: unknown): HistoryTurn[] {
  if (!Array.isArray(value)) return []
  const turns = value
    .filter(
      (t): t is HistoryTurn =>
        !!t &&
        typeof t === "object" &&
        (t.role === "user" || t.role === "assistant") &&
        typeof t.content === "string" &&
        t.content.trim().length > 0,
    )
    .map((t) => ({ role: t.role, content: t.content.slice(0, MAX_QUESTION_LENGTH * 2) }))
    .slice(-MAX_HISTORY_TURNS)
  // Anthropic requires the conversation to start with a user turn.
  while (turns.length > 0 && turns[0].role !== "user") turns.shift()
  return turns
}

function json(body: unknown, status: number, headers?: Record<string, string>) {
  return Response.json(body, { status, headers })
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return json({ error: "Ask CBIQ is not configured." }, 500)

  let body: { question?: unknown; history?: unknown }
  try {
    body = await request.json()
  } catch {
    return json({ error: "Invalid request body." }, 400)
  }
  const question = typeof body.question === "string" ? body.question.trim() : ""
  if (!question) return json({ error: "Please enter a question." }, 400)
  if (question.length > MAX_QUESTION_LENGTH) return json({ error: "That question is too long." }, 400)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: "Please sign in to use Ask CBIQ." }, 401)

  const { data: tierData } = await supabase.rpc("current_tier")
  const tier = chatTierFor(tierData)
  if (!tier) return json({ error: PREMIUM_REQUIRED_MESSAGE }, 403)
  const period = tier === "limited" ? "week" : "day"
  const { system: baseSystem, tools: tierTools } = TIER_CONFIG[tier]
  // Corporate members only; vendor-tier users and vendor-domain emails never get the hand-off tools.
  const signalsAllowed = (tier === "premium" || tier === "limited") && !isVendorEmail(user.email ?? "")
  const dataTools: Anthropic.Tool[] = signalsAllowed ? [...tierTools, PEER_ANSWERS_TOOL] : [...tierTools]
  const tools: Anthropic.Tool[] = signalsAllowed ? [...dataTools, ...SIGNAL_TOOLS] : dataTools
  const allowedTools = new Set(dataTools.map((t) => t.name))
  const resultsPending =
    tier === "premium" &&
    (await hasRecentSurveyCompletion({ id: user.id, email: user.email ?? "" })) &&
    !(await hasLinkedScore(supabase))
  const facts = tier === "premium" ? await memberFacts(supabase) : null
  // Loaded by the server so the model never has to choose to look up what the benchmark covers.
  const preloaded = await loadCatalog(supabase).catch((err: unknown) => ({
    error: err instanceof Error ? err.message : "Catalog load failed.",
  }))
  const preloadedCatalog = "error" in preloaded ? null : { survey_year: SURVEY_YEAR, questions: preloaded.questions }
  if ("error" in preloaded) console.error("[ask-cbiq] catalog preload failed:", preloaded.error)
  const catalogLogEntry = {
    tool: "get_question_catalog:server_preload",
    args: {} as ToolInput,
    result: "error" in preloaded ? { error: preloaded.error } : { questions: preloaded.questions.length },
  }
  const system = [
    baseSystem,
    ANSWER_RULES,
    preloadedCatalog ? catalogContext(preloadedCatalog.questions) : null,
    FIGURE_RULES,
    signalsAllowed ? SIGNAL_TOOL_RULES : null,
    signalsAllowed ? PEER_ANSWER_RULES : null,
    resultsPending ? RESULTS_PENDING_RULE : null,
    tier === "limited" ? LIMITED_ACCESS_RULE : null,
    facts?.text ?? null,
  ]
    .filter(Boolean)
    .join("\n\n")

  const { data: allowanceData, error: allowanceError } = await supabase.rpc("check_chat_allowance")
  if (allowanceError) return json({ error: "Could not check your question allowance. Please try again." }, 500)
  const remaining = Number(allowanceData ?? 0)
  if (!Number.isFinite(remaining) || remaining <= 0) {
    return json(
      {
        error:
          tier === "limited"
            ? LIMITED_ALLOWANCE_MESSAGE
            : "You have reached today's question limit. It resets at midnight UTC.",
      },
      429,
      { "X-Chat-Remaining": "0", "X-Chat-Period": period },
    )
  }

  const userEmail = user.email ?? ""
  let categories: string[] = []
  if (tier === "vendor" && userEmail) {
    const { data: profile } = await supabase
      .from("vendor_profiles")
      .select("service_categories")
      .eq("email", userEmail)
      .maybeSingle()
    const saved = Array.isArray(profile?.service_categories) ? (profile.service_categories as string[]) : []
    categories = Array.from(new Set(saved.map((v) => LEGACY_SERVICE_VALUES[v] ?? v)))
  }

  const anthropic = new Anthropic({ apiKey })
  const messages: Anthropic.MessageParam[] = [
    ...parseHistory(body.history).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ]

  const encoder = new TextEncoder()
  const toolsCalled: { tool: string; args: ToolInput }[] = []
  // Every data tool result from this exchange. Figures in the answer must appear here.
  const toolResults: { tool: string; args: ToolInput; result: unknown }[] = []
  let tokensIn = 0
  let tokensOut = 0
  let answer = ""

  // The insert must wait for the whole tool loop, not the response lifecycle:
  // after() keeps the function alive past stream close, and awaiting loopDone
  // guarantees the totals below are final before they are read.
  let markLoopDone!: () => void
  const loopDone = new Promise<void>((resolve) => {
    markLoopDone = resolve
  })
  after(async () => {
    await loopDone
    await logExchange({
      user_id: user.id,
      user_email: userEmail,
      question,
      answer: answer.trim(),
      tools_called: toolsCalled,
      tool_results: [
        catalogLogEntry,
        ...toolResults.map((t) => ({ tool: t.tool, args: t.args, result: capForLog(t.result) })),
      ],
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    })
  })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Nothing reaches the member until the loop ends. Text written in a turn that also called a
      // data tool is the model's working and is discarded; only text written after the last data
      // tool call is the answer. The drawer shows "Checking the benchmark..." until it arrives.
      let dataCalls = 0
      let failed = false
      const signals: AskSignals = {}

      const runLoop = async (maxTurns: number, maxDataCalls: number): Promise<string> => {
        let finalText = ""
        for (let turnCount = 1; ; turnCount++) {
          const message = await anthropic.messages.create({
            model: MODEL,
            max_tokens: MAX_TOKENS,
            system,
            tools,
            tool_choice: turnCount < maxTurns ? { type: "auto" } : { type: "none" },
            messages,
          })
          tokensIn += message.usage.input_tokens
          tokensOut += message.usage.output_tokens

          const text = message.content
            .filter((b): b is Anthropic.TextBlock => b.type === "text")
            .map((b) => b.text)
            .join("")
            .trim()
          const toolUses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
          if (toolUses.some((u) => !SIGNAL_TOOL_NAMES.has(u.name))) finalText = ""
          else if (text) finalText = finalText ? `${finalText}\n\n${text}` : text
          messages.push({ role: "assistant", content: message.content })
          if (message.stop_reason !== "tool_use" || toolUses.length === 0) return finalText

          const results: Anthropic.ToolResultBlockParam[] = []
          for (const use of toolUses) {
            const args = (use.input ?? {}) as ToolInput
            if (signalsAllowed && SIGNAL_TOOL_NAMES.has(use.name)) {
              toolsCalled.push({ tool: use.name, args })
              const valid = validateSignals(
                use.name === OFFER_PEER_QUESTION_TOOL.name
                  ? { peerQuestion: args }
                  : use.name === OFFER_TEAM_HELP_TOOL.name
                    ? { teamHelp: args }
                    : { partnerIntro: args },
              )
              if (valid) Object.assign(signals, valid)
              results.push({
                type: "tool_result",
                tool_use_id: use.id,
                is_error: !valid,
                content: valid
                  ? "Recorded. If your answer is already written, stop without writing anything more."
                  : `Rejected: arguments are outside the limits in the tool description. Fix them and call ${use.name} again.`,
              })
              continue
            }
            if (dataCalls >= maxDataCalls) {
              results.push({
                type: "tool_result",
                tool_use_id: use.id,
                is_error: true,
                content: "Tool call limit reached for this question. Answer with the data already retrieved.",
              })
              continue
            }
            dataCalls++
            toolsCalled.push({ tool: use.name, args })
            let result: unknown
            try {
              result = await runTool(use.name, args, { supabase, categories, allowedTools })
            } catch (err) {
              result = { error: err instanceof Error ? err.message : "Tool failed." }
            }
            toolResults.push({ tool: use.name, args, result })
            results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(result) })
          }
          messages.push({ role: "user", content: results })
        }
      }

      const cleanAnswer = (text: string) => {
        const cleaned = sanitizeAnswer(text)
        if (facts) return fixSegmentClaims(cleaned, facts.unknown)
        return tier === "limited" ? fixSegmentClaims(cleaned, ["size", "industry", "region"]) : cleaned
      }
      const unverifiedIn = (text: string) =>
        findUnverifiedFigures(
          text,
          allowedFigures(
            // The preloaded catalog counts the same as a get_question_catalog call did before.
            [...(preloadedCatalog ? [preloadedCatalog] : []), ...toolResults.map((t) => t.result)],
            question,
          ),
        )
      // A lookup failed and no other data lookup returned figures, so the reply cannot be "no data".
      const hasPeerAnswers = () =>
        toolResults.some(
          (t) =>
            t.tool === PEER_ANSWERS_TOOL.name &&
            isRecord(t.result) &&
            Array.isArray(t.result.questions) &&
            t.result.questions.length > 0,
        )
      const retrievalFailed = (text: string) =>
        toolResults.some((t) => isFailedLookup(t.result)) &&
        !toolResults.some(
          (t) =>
            t.tool !== "get_question_catalog" &&
            t.tool !== PEER_ANSWERS_TOOL.name &&
            !isFailedLookup(t.result),
        ) &&
        !hasPeerAnswers() &&
        !hasPercentFigure(text)

      try {
        answer = cleanAnswer(await runLoop(MAX_TURNS, MAX_TOOL_CALLS))
        const madeDataLookup = () => toolResults.some((t) => DATA_LOOKUP_TOOLS.has(t.tool))
        if (NOT_COLLECTED_PATTERN.test(answer) && !/identit|anonymous/i.test(answer) && !madeDataLookup()) {
          console.error("[ask-cbiq] not-covered answer without a data lookup, retrying:", { question })
          toolsCalled.push({ tool: "no_lookup:retry", args: {} })
          messages.push({ role: "user", content: NO_LOOKUP_RETRY_MESSAGE })
          answer = cleanAnswer(await runLoop(RETRY_MAX_TURNS, MAX_TOOL_CALLS + RETRY_EXTRA_TOOL_CALLS))
        }
        let unverified = unverifiedIn(answer)
        if (unverified.length > 0) {
          console.error("[ask-cbiq] unverified figures, retrying:", { question, unverified })
          toolsCalled.push({ tool: "verification:retry", args: { unverified } })
          messages.push({
            role: "user",
            content: `Before this answer is sent: ${unverified.map((f) => `“${f}”`).join(", ")} ${
              unverified.length === 1 ? "does" : "do"
            } not appear in any tool result from this exchange. Rewrite the complete answer using only figures exactly as they appear in your tool results, each with its base. Do not combine percentages. Call a tool again if you need a figure. Write only the answer for the member.`,
          })
          answer = cleanAnswer(await runLoop(RETRY_MAX_TURNS, MAX_TOOL_CALLS + RETRY_EXTRA_TOOL_CALLS))
          unverified = unverifiedIn(answer)
          if (unverified.length > 0) {
            console.error("[ask-cbiq] unverified figures after retry:", { question, unverified })
            toolsCalled.push({ tool: "verification:failed", args: { unverified } })
            answer = UNVERIFIED_MESSAGE
          }
        }
        if (answer !== UNVERIFIED_MESSAGE && retrievalFailed(answer)) {
          const errors = toolResults
            .filter((t) => isFailedLookup(t.result))
            .map((t) => ({ tool: t.tool, args: t.args, error: (t.result as { error: string }).error }))
          console.error("[ask-cbiq] retrieval failed:", { question, errors })
          toolsCalled.push({ tool: "retrieval:failed", args: { errors } })
          answer = RETRIEVAL_FAILED_MESSAGE
        }
      } catch (err) {
        console.error("[ask-cbiq] model error:", err)
        failed = true
        answer = ""
      }

      try {
        // The fallback messages go out exactly as written, with no buttons attached.
        if (answer === UNVERIFIED_MESSAGE || answer === RETRIEVAL_FAILED_MESSAGE) failed = true
        // The custom analysis link sits under the buttons; the answer text never repeats it.
        if (!failed) answer = stripActionOffers(stripCustomAnalysis(answer))

        // Provider safety net runs first; when it attaches a list offer, the peer safety net is skipped.
        if (!failed && signalsAllowed && !signals.partnerIntro && !signals.teamHelp && answer) {
          try {
            const net = await classifyProviderQuestion(anthropic, question)
            tokensIn += net.tokensIn
            tokensOut += net.tokensOut
            if (net.area) {
              signals.partnerIntro = { serviceArea: net.area }
              toolsCalled.push({ tool: "offer_partner_intro:safety_net", args: { serviceArea: net.area } })
            } else if (net.teamTopic) {
              signals.teamHelp = { topic: net.teamTopic }
              toolsCalled.push({ tool: "offer_team_help:safety_net", args: { topic: net.teamTopic } })
            }
          } catch (err) {
            console.error("[ask-cbiq] provider safety net failed:", err)
          }
        }
        if (signalsAllowed && !failed) answer = syncProviderSentence(answer, signals.partnerIntro?.serviceArea)

        if (
          !failed &&
          signalsAllowed &&
          !signals.partnerIntro &&
          !signals.teamHelp &&
          !signals.peerQuestion &&
          answer &&
          // An answer quoting a peer question result already covers the subject.
          !(hasPeerAnswers() && hasPercentFigure(answer)) &&
          NOT_COLLECTED_PATTERN.test(answer) &&
          !/identit|anonymous/i.test(answer)
        ) {
          try {
            const net = await draftPeerQuestion(anthropic, question, answer)
            tokensIn += net.tokensIn
            tokensOut += net.tokensOut
            if (net.draft) {
              signals.peerQuestion = net.draft
              toolsCalled.push({ tool: "offer_peer_question:safety_net", args: { ...net.draft } })
            }
          } catch (err) {
            console.error("[ask-cbiq] peer question safety net failed:", err)
          }
        }
        if (!answer) {
          answer = failed
            ? "Sorry, something went wrong. Please try again."
            : "Sorry, I could not put an answer together for that. Please try asking another way."
        }
        controller.enqueue(encoder.encode(answer))
        const out = signalsAllowed && !failed ? validateSignals(signals) : null
        if (out) controller.enqueue(encoder.encode(`${SIGNALS_SEPARATOR}${JSON.stringify(out)}`))
      } catch {
        // Client already disconnected.
      } finally {
        markLoopDone()
        try {
          controller.close()
        } catch {
          // Stream already closed or cancelled by the client.
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Chat-Remaining": String(remaining),
      "X-Chat-Period": period,
    },
  })
}

async function logExchange(row: {
  user_id: string
  user_email: string
  question: string
  answer: string
  tools_called: { tool: string; args: ToolInput }[]
  tool_results: { tool: string; args: ToolInput; result: unknown }[]
  tokens_in: number
  tokens_out: number
}) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) return
    const admin = createServiceClient(url, key, { auth: { persistSession: false } })
    const { error } = await admin.from("ask_cbiq_log").insert(row)
    if (error) console.error("[ask-cbiq] log insert failed:", error.message)
  } catch (err) {
    console.error("[ask-cbiq] log insert threw:", err)
  }
}
