import "server-only"
import { sendEmailBatch, type BatchEmail } from "@/lib/email"
import { answerLink, oneClickUnsubscribeLink, unsubscribeLink } from "@/lib/pulse-links"
import type { PulseQuestionRow } from "@/lib/pulse-server"

const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.cbiq.ai"
const CBIQ_LOGO = "https://www.cbiq.ai/cbiq-lockup-transparent.png"
// Quoted because the display name contains parentheses (RFC 5322).
const PULSE_FROM = '"CBIQ from Global Mobility Executive (GME)" <crossborderiq@gemevents.co>'
const SUBJECT = "A quick question from a fellow Global Mobility leader"
const PREVIEW_TEXT = "One click to answer. See how your peers responded."
const ASK_URL = `${APP}/login?next=${encodeURIComponent("/premium-dashboard?tab=community&compose=1")}`

const FONT = "Arial,Helvetica,sans-serif"
const TEXT = "#1f2937"
const MUTED = "#6b7280"
const TEAL = "#16b8a6"
const TEAL_DARK = "#0f766e"
const NAVY = "#0a1628"
const PAGE_BG = "#f4f6f8"
const NO_HYPHEN = "hyphens:none;-ms-hyphens:none;-webkit-hyphens:none;mso-hyphenate:none;word-break:normal;"

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function answerButton(href: string, label: string): string {
  return `
<tr>
  <td align="center" valign="middle" height="48" bgcolor="${TEAL}" style="height:48px;vertical-align:middle;background-color:${TEAL};border-radius:6px;padding:0;">
    <a href="${href}" target="_blank" style="display:block;padding:0 20px;font-family:${FONT};${NO_HYPHEN}font-size:16px;font-weight:bold;line-height:48px;mso-line-height-rule:exactly;color:#ffffff;text-decoration:none;text-align:center;border-radius:6px;"><span style="color:#ffffff;text-decoration:none;">${escapeHtml(label)}</span></a>
  </td>
</tr>`
}

const SPACER_ROW = `<tr><td height="10" style="height:10px;font-size:10px;line-height:10px;">&nbsp;</td></tr>`

export function buildPulseEmail(question: PulseQuestionRow, email: string): BatchEmail {
  const unsubUrl = unsubscribeLink(email)
  const oneClickUrl = oneClickUnsubscribeLink(email)
  const askedBy = !question.has_submitter
    ? "A question Global Mobility leaders are asking"
    : question.submitter_industry
      ? `Asked by a Global Mobility leader in ${escapeHtml(question.submitter_industry)}`
      : "Asked by a Global Mobility leader"

  const buttonRows = question.options
    .map((option, index) => answerButton(answerLink(question.id, email, index), option))
    .join(SPACER_ROW)

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${SUBJECT}</title>
</head>
<body style="margin:0;padding:0;background-color:${PAGE_BG};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE_BG};">${PREVIEW_TEXT}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE_BG}" style="background-color:${PAGE_BG};">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td bgcolor="${NAVY}" style="background-color:${NAVY};padding:22px 32px;">
            <img src="${CBIQ_LOGO}" alt="CBIQ" height="28" style="display:block;border:0;height:28px;" />
          </td>
        </tr>
        <tr>
          <td bgcolor="#ffffff" style="background-color:#ffffff;padding:32px;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding:0 0 12px;font-family:${FONT};${NO_HYPHEN}font-size:22px;line-height:1.3;font-weight:bold;color:${NAVY};">One question. One click.</td>
              </tr>
              <tr>
                <td style="padding:0 0 24px;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};">CBIQ is the benchmark and peer community from the team behind Global Mobility Executive (GME). Each week, one member puts a question to fellow Global Mobility leaders. Answer with a single click below and see how your peers responded.</td>
              </tr>
              <tr>
                <td bgcolor="${PAGE_BG}" style="background-color:${PAGE_BG};padding:20px;border-radius:6px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="padding:0 0 6px;font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.4;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${TEAL_DARK};">THIS WEEK&#39;S PEER QUESTION</td>
                    </tr>
                    <tr>
                      <td style="padding:0 0 12px;font-family:${FONT};${NO_HYPHEN}font-size:13px;line-height:1.4;color:${MUTED};">${askedBy}</td>
                    </tr>
                    <tr>
                      <td style="font-family:${FONT};${NO_HYPHEN}font-size:20px;line-height:1.4;font-weight:bold;color:${NAVY};">${escapeHtml(question.question)}</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:24px 0 12px;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;font-weight:bold;color:${TEXT};">Choose your answer:</td>
              </tr>
              <tr>
                <td>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    ${buttonRows}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:14px;line-height:1.5;color:${MUTED};">Your answer is anonymous. No names or companies are ever shown. Results appear once 10 leaders have answered.</td>
              </tr>
              <tr>
                <td style="padding:28px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr><td height="1" bgcolor="#e5e7eb" style="height:1px;background-color:#e5e7eb;font-size:1px;line-height:1px;">&nbsp;</td></tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:24px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};"><strong>Have a question of your own?</strong> Ask the community and get answers from your peers. <a href="${ASK_URL}" target="_blank" style="color:${TEAL_DARK};font-weight:bold;text-decoration:underline;">Ask a question</a></td>
              </tr>
              <tr>
                <td style="padding:32px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.5;color:${MUTED};">You are receiving this because you are a CBIQ member or have contributed to the CBIQ benchmark through Global Mobility Executive (GME). <a href="${unsubUrl}" target="_blank" style="color:${MUTED};text-decoration:underline;">Unsubscribe</a></td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`

  return {
    from: PULSE_FROM,
    to: email,
    subject: SUBJECT,
    html,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  }
}

export async function sendPulseEmails(question: PulseQuestionRow, emails: string[]) {
  const messages = emails.filter((e) => e && e.includes("@")).map((e) => buildPulseEmail(question, e))
  return sendEmailBatch(messages)
}

const RESULTS_SUBJECT = "The results are in: how your peers answered"
const RESULTS_PREVIEW_TEXT = "See how fellow Global Mobility leaders answered the question you responded to."
const COMMUNITY_URL = `${APP}/login?next=${encodeURIComponent("/premium-dashboard?tab=community")}`
const BAR_EMPTY = "#e5e7eb"

export interface PulseResultsData {
  question: string
  options: string[]
  answer_count: number
  results: Record<string, number>
}

export interface PulseResultsRecipient {
  email: string
  answer: string | null
}

function percentOf(count: number, total: number): number {
  if (!total || total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((count / total) * 100)))
}

function barCell(widthPct: number, color: string): string {
  return `<td width="${widthPct}%" height="10" bgcolor="${color}" style="width:${widthPct}%;height:10px;background-color:${color};font-size:1px;line-height:10px;mso-line-height-rule:exactly;">&nbsp;</td>`
}

function resultRow(option: string, pct: number, mine: boolean): string {
  const tag = mine
    ? ` <span style="font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.4;font-weight:bold;color:${TEAL_DARK};white-space:nowrap;">Your answer</span>`
    : ""
  const cells = pct <= 0 ? barCell(100, BAR_EMPTY) : pct >= 100 ? barCell(100, TEAL) : barCell(pct, TEAL) + barCell(100 - pct, BAR_EMPTY)

  return `
<tr>
  <td style="padding:16px 0 6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="left" valign="bottom" style="font-family:${FONT};${NO_HYPHEN}font-size:15px;line-height:1.4;font-weight:${mine ? "bold" : "normal"};color:${TEXT};">${escapeHtml(option)}${tag}</td>
        <td align="right" valign="bottom" width="56" style="width:56px;padding-left:12px;font-family:${FONT};${NO_HYPHEN}font-size:15px;line-height:1.4;font-weight:bold;color:${NAVY};white-space:nowrap;">${pct}%</td>
      </tr>
    </table>
  </td>
</tr>
<tr>
  <td>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;height:10px;">
      <tr>${cells}</tr>
    </table>
  </td>
</tr>`
}

export function buildPulseResultsEmail(
  data: PulseResultsData,
  recipient: PulseResultsRecipient,
  subjectPrefix = "",
): BatchEmail {
  const unsubUrl = unsubscribeLink(recipient.email)
  const oneClickUrl = oneClickUnsubscribeLink(recipient.email)
  const subject = subjectPrefix ? `${subjectPrefix} ${RESULTS_SUBJECT}` : RESULTS_SUBJECT
  const rows = data.options
    .map((option) => resultRow(option, percentOf(Number(data.results[option]) || 0, data.answer_count), option === recipient.answer))
    .join("")

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${PAGE_BG};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE_BG};">${RESULTS_PREVIEW_TEXT}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${PAGE_BG}" style="background-color:${PAGE_BG};">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
        <tr>
          <td bgcolor="${NAVY}" style="background-color:${NAVY};padding:22px 32px;">
            <img src="${CBIQ_LOGO}" alt="CBIQ" height="28" style="display:block;border:0;height:28px;" />
          </td>
        </tr>
        <tr>
          <td bgcolor="#ffffff" style="background-color:#ffffff;padding:32px;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding:0 0 12px;font-family:${FONT};${NO_HYPHEN}font-size:22px;line-height:1.3;font-weight:bold;color:${NAVY};">The results are in</td>
              </tr>
              <tr>
                <td style="padding:0 0 24px;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};">You answered a question from a fellow Global Mobility leader. Here is how your peers responded.</td>
              </tr>
              <tr>
                <td bgcolor="${PAGE_BG}" style="background-color:${PAGE_BG};padding:20px;border-radius:6px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="padding:0 0 8px;font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.4;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${TEAL_DARK};">THE QUESTION</td>
                    </tr>
                    <tr>
                      <td style="font-family:${FONT};${NO_HYPHEN}font-size:20px;line-height:1.4;font-weight:bold;color:${NAVY};">${escapeHtml(data.question)}</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:8px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    ${rows}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:13px;line-height:1.5;color:${MUTED};">Base: ${data.answer_count} leaders</td>
              </tr>
              <tr>
                <td style="padding:28px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    ${answerButton(COMMUNITY_URL, "See what else leaders are asking")}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:28px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr><td height="1" bgcolor="#e5e7eb" style="height:1px;background-color:#e5e7eb;font-size:1px;line-height:1px;">&nbsp;</td></tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:24px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.5;color:${TEXT};"><strong>Have a question of your own?</strong> Ask the community and get answers from your peers. <a href="${ASK_URL}" target="_blank" style="color:${TEAL_DARK};font-weight:bold;text-decoration:underline;">Ask a question</a></td>
              </tr>
              <tr>
                <td style="padding:32px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.5;color:${MUTED};">You are receiving this because you are a CBIQ member or have contributed to the CBIQ benchmark through Global Mobility Executive (GME). <a href="${unsubUrl}" target="_blank" style="color:${MUTED};text-decoration:underline;">Unsubscribe</a></td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`

  return {
    from: PULSE_FROM,
    to: recipient.email,
    subject,
    html,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  }
}

export async function sendPulseResultsEmails(
  data: PulseResultsData,
  recipients: PulseResultsRecipient[],
  subjectPrefix = "",
) {
  const messages = recipients
    .filter((r) => r?.email && r.email.includes("@"))
    .map((r) => buildPulseResultsEmail(data, r, subjectPrefix))
  return sendEmailBatch(messages)
}
