import "server-only"
import { sendEmailBatch, type BatchEmail } from "@/lib/email"
import { answerLink, unsubscribeLink } from "@/lib/pulse-links"
import type { PulseQuestionRow } from "@/lib/pulse-server"

const CBIQ_LOGO = "https://www.cbiq.ai/cbiq-lockup-transparent.png"
const SUBJECT = "One question from your peers this week"

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function buildPulseEmail(question: PulseQuestionRow, email: string): BatchEmail {
  const unsubUrl = unsubscribeLink(email)
  const askedBy = question.submitter_industry
    ? `Asked by a Global Mobility leader in ${escapeHtml(question.submitter_industry)}`
    : "Asked by a Global Mobility leader"

  const buttons = question.options
    .map(
      (option, index) =>
        `<a href="${answerLink(question.id, email, index)}" style="display:block;background-color:#16b8a6;color:#ffffff;text-decoration:none;padding:14px 20px;border-radius:6px;font-size:16px;font-weight:bold;text-align:center;margin:0 0 10px;">${escapeHtml(option)}</a>`,
    )
    .join("")

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0a1628;">
  <div style="background-color:#0a1628;padding:22px 32px;border-radius:8px 8px 0 0;">
    <img src="${CBIQ_LOGO}" alt="CBIQ" height="28" style="display:block;border:0;height:28px;" />
  </div>
  <div style="padding:32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;">
    <h1 style="font-size:14px;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;margin:0 0 8px;">This week's question</h1>
    <p style="font-size:13px;color:#6b7280;margin:0 0 16px;">${askedBy}</p>
    <p style="font-size:22px;line-height:1.4;font-weight:bold;margin:0 0 24px;">${escapeHtml(question.question)}</p>
    ${buttons}
    <p style="font-size:14px;line-height:1.6;color:#374151;margin:20px 0 0;">One click records your answer and shows you how your peers answered. Answers are anonymous. Results appear once 10 members have answered.</p>
    <p style="font-size:12px;line-height:1.6;color:#6b7280;margin:32px 0 0;border-top:1px solid #e5e7eb;padding-top:16px;">You are receiving this because you are a CBIQ member. <a href="${unsubUrl}" style="color:#6b7280;text-decoration:underline;">Unsubscribe</a></p>
  </div>
</div>`.trim()

  return {
    to: email,
    subject: SUBJECT,
    html,
    headers: { "List-Unsubscribe": `<${unsubUrl}>` },
  }
}

export async function sendPulseEmails(question: PulseQuestionRow, emails: string[]) {
  const messages = emails.filter((e) => e && e.includes("@")).map((e) => buildPulseEmail(question, e))
  return sendEmailBatch(messages)
}
