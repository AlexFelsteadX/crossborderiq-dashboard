export type ShortReportConfig = {
  slug: string
  metaTitle: string
  metaDescription: string
  eyebrow: string
  title: string
  intro: string
  cover: { src: string; alt: string; width: number; height: number }
  pdf: { href: string; downloadFilename: string }
  downloadLabel: string
  findings: { title: string; items: string[] }
  premium: { title: string; text: string; button: string }
  starterQuestions: string[]
  closingLine: string
}

export const PHILADELPHIA_2026: ShortReportConfig = {
  slug: "philadelphia-2026",
  metaTitle: "GME Leaders Exchange Breakfast Philadelphia: The Room and the Market",
  metaDescription:
    "How the 10 Global Mobility leaders in the Philadelphia room compare with the wider market in 2026.",
  eyebrow: "GME LEADERS EXCHANGE BREAKFAST PHILADELPHIA · DECEMBER 8, 2026",
  title: "The Room and the Market",
  intro: "How the 10 Global Mobility leaders in the Philadelphia room compare with the wider market in 2026.",
  cover: {
    src: "/reports/covers/philadelphia-2026-room-and-market-cover.png",
    alt: "Cover of The Room and the Market, GME Leaders Exchange Breakfast Philadelphia",
    width: 1412,
    height: 784,
  },
  pdf: {
    href: "/reports/gme-leaders-exchange-philadelphia-2026.pdf",
    downloadFilename: "gme-leaders-exchange-philadelphia-2026.pdf",
  },
  downloadLabel: "Download the full report (PDF)",
  findings: {
    title: "Three things the room told us",
    items: [
      "90% of the room (9 of 10) are investing in process automation, against 48% of the market (base 369).",
      "80% (8 of 10) expect immigration policy to reshape Global Mobility over the next three years, against 33% of the market (base 320).",
      "The room splits evenly on technology: 40% (4 of 10) run a dedicated Global Mobility platform and 40% (4 of 10) run on spreadsheets, against 39% and 27% of the market (base 340).",
    ],
  },
  premium: {
    title: "See your own program against the market",
    text: "Delegates have 30 days of CBIQ Premium access. Sign in with the email you registered with to see your own program against every benchmark in this report.",
    button: "Sign in to CBIQ",
  },
  starterQuestions: [
    "How many Global Mobility programs still run on spreadsheets?",
    "What are leaders investing in most over the next 12 to 18 months?",
    "How are other programs using AI today?",
  ],
  closingLine:
    "Every organization is anonymous. No individual or organization is named. GME hosts the Leaders Exchange. Data powered by CBIQ.",
}
