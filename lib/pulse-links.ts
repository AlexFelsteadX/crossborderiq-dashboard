import "server-only"
import { createHmac, timingSafeEqual } from "crypto"

const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.cbiq.ai"

function secret(): string | null {
  return process.env.PULSE_LINK_SECRET || null
}

function sign(payload: string): string {
  const key = secret()
  if (!key) throw new Error("PULSE_LINK_SECRET is not set")
  return createHmac("sha256", key).update(payload).digest("base64url")
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

function verify(payload: string, token: string | null | undefined): boolean {
  const key = secret()
  if (!key || !token) return false
  const expected = createHmac("sha256", key).update(payload).digest("base64url")
  return safeEqual(expected, token)
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function encodeEmail(email: string): string {
  return Buffer.from(normalizeEmail(email), "utf8").toString("base64url")
}

export function decodeEmail(encoded: string | null | undefined): string | null {
  if (!encoded) return null
  try {
    const email = normalizeEmail(Buffer.from(encoded, "base64url").toString("utf8"))
    return email.includes("@") ? email : null
  } catch {
    return null
  }
}

const answerPayload = (questionId: string, email: string) => `answer|${questionId}|${normalizeEmail(email)}`
const unsubPayload = (email: string) => `unsub|${normalizeEmail(email)}`

export function answerLink(questionId: string, email: string, optionIndex: number): string {
  const params = new URLSearchParams({
    q: questionId,
    e: encodeEmail(email),
    a: String(optionIndex),
    t: sign(answerPayload(questionId, email)),
  })
  return `${APP}/pulse/answer?${params.toString()}`
}

export function unsubscribeLink(email: string): string {
  const params = new URLSearchParams({ e: encodeEmail(email), t: sign(unsubPayload(email)) })
  return `${APP}/pulse/unsubscribe?${params.toString()}`
}

/**
 * Same signed e and t as unsubscribeLink, on a route that accepts the RFC 8058
 * one-click POST. A GET to it redirects to the confirmation page.
 */
export function oneClickUnsubscribeLink(email: string): string {
  const params = new URLSearchParams({ e: encodeEmail(email), t: sign(unsubPayload(email)) })
  return `${APP}/api/pulse/unsubscribe/one-click?${params.toString()}`
}

/** Returns the lowercased email when the answer token is valid, otherwise null. */
export function verifyAnswerToken(questionId: string | null | undefined, emailB64: string | null | undefined, token: string | null | undefined): string | null {
  const email = decodeEmail(emailB64)
  if (!questionId || !email) return null
  return verify(answerPayload(questionId, email), token) ? email : null
}

/** Returns the lowercased email when the unsubscribe token is valid, otherwise null. */
export function verifyUnsubscribeToken(emailB64: string | null | undefined, token: string | null | undefined): string | null {
  const email = decodeEmail(emailB64)
  if (!email) return null
  return verify(unsubPayload(email), token) ? email : null
}
