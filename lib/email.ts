import { Resend } from "resend"

// Server-only transactional email helper.
// NEVER import this into a client component — it relies on process.env.RESEND_API_KEY.
const resend = new Resend(process.env.RESEND_API_KEY)

const FROM_ADDRESS = "CBIQ <crossborderiq@gemevents.co>"
const DEFAULT_REPLY_TO = "crossborderiq@gemevents.co"

interface SendEmailParams {
  to: string | string[]
  subject: string
  html: string
  replyTo?: string
}

type SendEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; error: unknown }

/**
 * Sends a transactional email via Resend.
 *
 * Never throws — on failure it logs server-side and returns { ok: false, error },
 * so callers such as webhooks never break if an email fails to send.
 */
export async function sendEmail({
  to,
  subject,
  html,
  replyTo,
}: SendEmailParams): Promise<SendEmailResult> {
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html,
      replyTo: replyTo ?? DEFAULT_REPLY_TO,
    })

    if (error) {
      console.error("[v0] sendEmail failed:", error)
      return { ok: false, error }
    }

    return { ok: true, id: data?.id ?? null }
  } catch (error) {
    console.error("[v0] sendEmail threw:", error)
    return { ok: false, error }
  }
}

export interface BatchEmail {
  from?: string
  to: string
  subject: string
  html: string
  text?: string
  headers?: Record<string, string>
}

const BATCH_SIZE = 100
// Resend's default limit is 2 requests per second.
const BATCH_PAUSE_MS = 600

/**
 * Sends many individual emails through Resend's batch API, 100 per request.
 * Never throws. Returns how many were accepted and how many failed.
 */
export async function sendEmailBatch(messages: BatchEmail[]): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0

  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const chunk = messages.slice(i, i + BATCH_SIZE)
    try {
      const { error } = await resend.batch.send(
        chunk.map((m) => ({
          from: m.from ?? FROM_ADDRESS,
          to: m.to,
          subject: m.subject,
          html: m.html,
          // Only set when provided, so messages without a text part are sent exactly as before.
          ...(m.text ? { text: m.text } : {}),
          replyTo: DEFAULT_REPLY_TO,
          headers: m.headers,
        })),
      )
      if (error) {
        console.error("[v0] sendEmailBatch chunk failed:", error)
        failed += chunk.length
      } else {
        sent += chunk.length
      }
    } catch (error) {
      console.error("[v0] sendEmailBatch chunk threw:", error)
      failed += chunk.length
    }

    if (i + BATCH_SIZE < messages.length) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_PAUSE_MS))
    }
  }

  return { sent, failed }
}
