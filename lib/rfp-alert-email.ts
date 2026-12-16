import "server-only"
import { sendEmailBatch, type BatchEmail } from "@/lib/email"
import { rfpOneClickUnsubscribeLink, rfpUnsubscribeLink } from "@/lib/rfp-alert-links"

// Only the fields shown in the email. ref and batch_id are internal and must never reach this module.
export interface RfpAlertOpportunity {
  stage: string | null
  industry_group: string | null
  region_group: string | null
  size_band: string | null
  contributed_at: string | null
}

const CBIQ_LOGO = "https://www.cbiq.ai/cbiq-lockup-transparent.png"
const RFP_FROM = "CBIQ <crossborderiq@gemevents.co>"
const PIPELINE_URL = "https://www.cbiq.ai/vendor-premium-dashboard#rfp-pipeline"
const PREVIEW_TEXT = "New organizations have entered the RFP pipeline on CBIQ."
const BUTTON_LABEL = "View in the RFP pipeline"
const SIGN_IN_NOTE =
  "Sign in to see what each organization outsources, the pressures it reports, its technology and program size."
const FOOTER_NOTE = "Organizations are never named. You are receiving this because you are a CBIQ vendor member."
const UNSUBSCRIBE_LABEL = "Unsubscribe from pipeline alerts"

const FONT = "Arial,Helvetica,sans-serif"
const TEXT = "#1f2937"
const MUTED = "#6b7280"
const TEAL = "#16b8a6"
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

const clean = (value: string | null | undefined) => (value ?? "").trim()

export function rfpAlertSubject(count: number): string {
  return count === 1 ? "1 new organization in market on CBIQ" : `${count} new organizations in market on CBIQ`
}

function heading(count: number): string {
  return count === 1
    ? "1 new organization has entered the RFP pipeline"
    : `${count} new organizations have entered the RFP pipeline`
}

/** RFP active first, otherwise the order the database returned. */
export function orderOpportunities<T extends { stage: string | null }>(rows: T[]): T[] {
  const isActive = (row: T) => clean(row.stage).toLowerCase() === "rfp active"
  return [...rows.filter(isActive), ...rows.filter((row) => !isActive(row))]
}

function detailLine(o: RfpAlertOpportunity): string {
  const size = clean(o.size_band)
  const sizeText = size && !/employees/i.test(size) ? `${size} employees` : size
  return [clean(o.industry_group), clean(o.region_group), sizeText].filter(Boolean).join(" · ")
}

function opportunityBlock(o: RfpAlertOpportunity): string {
  const details = detailLine(o)
  const source = clean(o.contributed_at)
  return `
<tr>
  <td bgcolor="${PAGE_BG}" style="background-color:${PAGE_BG};padding:16px 20px;border-radius:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="font-family:${FONT};${NO_HYPHEN}font-size:16px;line-height:1.4;font-weight:bold;color:${NAVY};">${escapeHtml(clean(o.stage))}</td>
      </tr>${
        details
          ? `
      <tr>
        <td style="padding:4px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:15px;line-height:1.5;color:${TEXT};">${escapeHtml(details)}</td>
      </tr>`
          : ""
      }${
        source
          ? `
      <tr>
        <td style="padding:6px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:13px;line-height:1.4;color:${MUTED};">From: ${escapeHtml(source)}</td>
      </tr>`
          : ""
      }
    </table>
  </td>
</tr>`
}

const SPACER_ROW = `<tr><td height="12" style="height:12px;font-size:12px;line-height:12px;">&nbsp;</td></tr>`

function buildText(opportunities: RfpAlertOpportunity[], unsubUrl: string): string {
  const blocks = opportunities.map((o) => {
    const lines = [clean(o.stage)]
    const details = detailLine(o)
    if (details) lines.push(details)
    if (clean(o.contributed_at)) lines.push(`From: ${clean(o.contributed_at)}`)
    return lines.join("\n")
  })
  return [
    heading(opportunities.length),
    "",
    blocks.join("\n\n"),
    "",
    `${BUTTON_LABEL}: ${PIPELINE_URL}`,
    "",
    SIGN_IN_NOTE,
    "",
    "---",
    FOOTER_NOTE,
    `${UNSUBSCRIBE_LABEL}: ${unsubUrl}`,
  ].join("\n")
}

export function buildRfpAlertEmail(opportunities: RfpAlertOpportunity[], email: string, subjectPrefix = ""): BatchEmail {
  const ordered = orderOpportunities(opportunities)
  const unsubUrl = rfpUnsubscribeLink(email)
  const oneClickUrl = rfpOneClickUnsubscribeLink(email)
  const subject = `${subjectPrefix}${rfpAlertSubject(ordered.length)}`
  const blocks = ordered.map(opportunityBlock).join(SPACER_ROW)

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(subject)}</title>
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
                <td style="padding:0 0 24px;font-family:${FONT};${NO_HYPHEN}font-size:22px;line-height:1.3;font-weight:bold;color:${NAVY};">${escapeHtml(heading(ordered.length))}</td>
              </tr>
              <tr>
                <td>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    ${blocks}
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:28px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" valign="middle" height="48" bgcolor="${TEAL}" style="height:48px;vertical-align:middle;background-color:${TEAL};border-radius:6px;padding:0;">
                        <a href="${escapeHtml(PIPELINE_URL)}" target="_blank" style="display:block;padding:0 20px;font-family:${FONT};${NO_HYPHEN}font-size:16px;font-weight:bold;line-height:48px;mso-line-height-rule:exactly;color:#ffffff;text-decoration:none;text-align:center;border-radius:6px;"><span style="color:#ffffff;text-decoration:none;">${BUTTON_LABEL}</span></a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:14px;line-height:1.5;color:${MUTED};">${SIGN_IN_NOTE}</td>
              </tr>
              <tr>
                <td style="padding:28px 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr><td height="1" bgcolor="#e5e7eb" style="height:1px;background-color:#e5e7eb;font-size:1px;line-height:1px;">&nbsp;</td></tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:24px 0 0;font-family:${FONT};${NO_HYPHEN}font-size:12px;line-height:1.5;color:${MUTED};">${FOOTER_NOTE} <a href="${escapeHtml(unsubUrl)}" target="_blank" style="color:${MUTED};text-decoration:underline;">${UNSUBSCRIBE_LABEL}</a></td>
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
    from: RFP_FROM,
    to: email,
    subject,
    html,
    text: buildText(ordered, unsubUrl),
    headers: {
      "List-Unsubscribe": `<${oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  }
}

/** Keeps only the display fields, so internal columns can never be passed to the builder by accident. */
export function toRfpAlertOpportunity(row: Record<string, unknown>): RfpAlertOpportunity {
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v))
  return {
    stage: str(row.stage),
    industry_group: str(row.industry_group),
    region_group: str(row.region_group),
    size_band: str(row.size_band),
    contributed_at: str(row.contributed_at),
  }
}

export function normalizeRecipients(rows: unknown[]): string[] {
  const emails = rows
    .map((row) => (typeof row === "string" ? row : (row as { email?: unknown } | null)?.email))
    .filter((e): e is string => typeof e === "string")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"))
  return [...new Set(emails)]
}

export async function sendRfpAlertEmails(opportunities: RfpAlertOpportunity[], emails: string[], subjectPrefix = "") {
  return sendEmailBatch(emails.map((email) => buildRfpAlertEmail(opportunities, email, subjectPrefix)))
}
