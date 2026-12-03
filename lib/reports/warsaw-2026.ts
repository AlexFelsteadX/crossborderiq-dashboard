import type { ReportLandingConfig } from "./types"

export const WARSAW_2026: ReportLandingConfig = {
  slug: "warsaw-2026",
  metaTitle: "GME Leaders Exchange Warsaw: The Room and the Market",
  metaDescription:
    "How the 21 Global Mobility leaders in the Warsaw room compare with the wider market in 2026.",
  hero: {
    eyebrow: "GME LEADERS EXCHANGE WARSAW",
    title: "The Room and the Market",
    subtitle: "How the 21 Global Mobility leaders in the room compare with the wider market in 2026",
    published: "Published December 3, 2026. Data powered by CBIQ.",
    cover: {
      src: "/reports/covers/warsaw-2026-room-and-market-cover.png",
      alt: "Cover of The Room and the Market, GME Leaders Exchange Warsaw",
      width: 1410,
      height: 791,
    },
  },
  pdf: {
    href: "/reports/warsaw-2026-room-and-market.pdf",
    downloadFilename: "warsaw-2026-room-and-market.pdf",
  },
  summary: {
    lead:
      "The Warsaw room says its model is working, runs on better technology than the market, and is still automating",
    findings: [
      {
        lead: "This room says its model works.",
        text:
          "48% of the room (10 of 21) say their existing mobility model is operating effectively, against 21% of the market (base 365).",
      },
      {
        lead: "And it is automating anyway.",
        text:
          "76% of the room (16 of 21) name process automation as an investment focus, against 47% of the market (base 362). Nine of the ten leaders who say their model is operating effectively are among them.",
      },
      {
        lead: "The room is ahead on AI.",
        text:
          "76% (16 of 21) are using AI today, piloting or in production, against 46% of the market (base 383). Only 10% (2 of 21) are not using AI at all, against 30% of the market.",
      },
      {
        lead: "Dedicated platforms are the norm here.",
        text: "62% (13 of 21) run a dedicated Global Mobility platform, against 39% of the market (base 331).",
      },
      {
        lead: "Leadership is asking for flexibility, not speed or assurance.",
        text:
          "43% (9 of 21) say leadership increasingly expects more flexible policies, against 22% of the market (base 311). Compliance assurance is named by 14% (3 of 21) against 34%, and faster deployment by 14% (3 of 21) against 31%.",
      },
      {
        lead: "The function sits in a different place.",
        text:
          "48% of the room (10 of 21) report into an HR shared service or Talent Acquisition, against 19% of the market (base 382). 43% (9 of 21) sit in a center of excellence, against 64% of the market (base 302).",
      },
    ],
    note:
      "With 21 leaders, each person is about five percentage points. This report only headlines gaps of roughly 15 points or more, which is three leaders or more.",
  },
  heroPair: {
    pairs: [
      {
        label: "Existing mobility model is operating effectively",
        room: { value: "48%", detail: "10 of 21" },
        market: { value: "21%", detail: "base 365" },
      },
      {
        label: "Investing in process automation",
        room: { value: "76%", detail: "16 of 21" },
        market: { value: "47%", detail: "base 362" },
      },
      {
        label: "Using AI today",
        room: { value: "76%", detail: "16 of 21" },
        market: { value: "46%", detail: "base 383" },
      },
      {
        label: "Dedicated Global Mobility platform",
        room: { value: "62%", detail: "13 of 21" },
        market: { value: "39%", detail: "base 331" },
      },
      {
        label: "Leadership expects more flexible policies",
        room: { value: "43%", detail: "9 of 21" },
        market: { value: "22%", detail: "base 311" },
      },
      {
        label: "Reports into an HR shared service or Talent Acquisition",
        room: { value: "48%", detail: "10 of 21" },
        market: { value: "19%", detail: "base 382" },
      },
    ],
  },
  index: {
    lead:
      "The room scores 55 out of 100 on the Market Transformation Index, against 47 for the market and 46 for Europe. All three sit in the Developing band.",
    bands: [
      { label: "Emerging", min: 0, max: 39 },
      { label: "Developing", min: 40, max: 59 },
      { label: "Established", min: 60, max: 79 },
      { label: "Leading", min: 80, max: 100 },
    ],
    markers: [
      { label: "Europe", value: 46, tone: "europe" },
      { label: "Market", value: 47, tone: "market" },
      { label: "Room", value: 55, tone: "room" },
    ],
    columns: {
      component: "Component",
      room: "Room (base 21)",
      market: "Market (base 334)",
      europe: "Europe (base 142)",
    },
    rows: [
      { component: "Scope and complexity of Global Mobility is growing", room: "52% (11)", market: "57%", europe: "53%" },
      { component: "Mobility strategy is clearly defined", room: "38% (8)", market: "38%", europe: "34%" },
      { component: "Strategy is aligned to the organization", room: "52% (11)", market: "37%", europe: "41%" },
      { component: "Technology and AI maturity (score)", room: "79", market: "58", europe: "58", isScore: true },
      { component: "Market Transformation Index", room: "55", market: "47", europe: "46", isTotal: true },
    ],
    scoreChip: "SCORE, NOT A PERCENT",
    note:
      "The index is the average of four components. The first three are the share of leaders who score a statement 6 or 7 out of 7. The fourth is a score out of 100, not a percent. The room's score sits five points below the Established band, which starts at 60. One leader's answers move it by about one point, so treat 55 as approximate.",
  },
  fullReport: {
    title: "Read the full report",
    text:
      "The full report covers who is in the room, reporting line and structure, pressures, leadership and employee expectations, technology and AI, investment focus, and the forces reshaping Global Mobility.",
  },
  questions: {
    title: "Questions for the room",
    items: [
      {
        lead: "Running well.",
        text:
          "Nearly half of you say your model is operating effectively, more than twice the market rate. What does effective mean in your organization, and how do you know?",
      },
      {
        lead: "Automating anyway.",
        text:
          "Sixteen of you are investing in process automation, including nine of the ten who say the model already works. What is still manual, and what would automating it change?",
      },
      {
        lead: "AI.",
        text:
          "Six of you have AI in production and ten are piloting. What took the six from pilot to production, and what has it delivered so far?",
      },
      {
        lead: "Flexibility.",
        text:
          "Your leadership is asking for more flexible policies more than for speed or compliance assurance. What kind of flexibility are they asking for, and who pays for it?",
      },
      {
        lead: "Where you sit.",
        text:
          "Nearly half of you report into a shared service or Talent Acquisition, and fewer of you sit in a center of excellence. Does that help or limit the function's voice on strategy?",
      },
      {
        lead: "Technology money.",
        text:
          "Eight of the 17 of you with a platform do not know which budget pays for it. Who owns the next technology decision?",
      },
    ],
  },
  cta: {
    title: "See how your own program compares",
    text:
      "This report shows the room. Your dashboard shows you. Compare your own program with the market on every measure in this report.",
    button: "Open my dashboard",
  },
  notes: {
    title: "Notes on the data",
    items: [
      {
        lead: "The room.",
        text:
          "21 Global Mobility leaders from 18 organizations, from their GME Leaders Exchange Warsaw registration answers. Service providers are not included.",
      },
      {
        lead: "The market.",
        text:
          "Global Mobility leaders at corporate employers who answered the same registration questions during 2026. Service providers are excluded. The base differs by question, so each figure states its own base. Most of the room's leaders are part of the market.",
      },
      {
        lead: "Europe.",
        text: "The part of that market headquartered in Continental Europe or the UK and Ireland.",
      },
      {
        lead: "Small room.",
        text:
          "One leader is about five percentage points. Gaps of fewer than three leaders are treated as in line with the market.",
      },
      {
        lead: "Market Transformation Index.",
        text:
          "The average of four components: scope and complexity growing, strategy clearly defined, strategy aligned to the organization (each the share scoring 6 or 7 out of 7), and technology and AI maturity (the average of the share using AI today and the share with a dedicated or partial platform).",
      },
      {
        lead: "Confidentiality.",
        text: "All figures are aggregated. No individual or organization is identified.",
      },
    ],
  },
  footerLine: "GME hosts the Leaders Exchange. Data powered by CBIQ.",
}
