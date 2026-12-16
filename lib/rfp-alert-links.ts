import "server-only"
import { createHmac, timingSafeEqual } from "crypto"
import { decodeEmail, encodeEmail, normalizeEmail } from "@/lib/pulse-links"

const APP = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.cbiq.ai"

// A different purpose string from the weekly question ("unsub|"), so a token
// signed for one list can never be accepted by the other.
const unsubPayload = (email: string) => `rfp-unsub|${normalizeEmail(email)}`

function sign(payload: string): string {
  const key = process.env.PULSE_LINK_SECRET
  if (!key) throw new Error("PULSE_LINK_SECRET is not set")
  return createHmac("sha256", key).update(payload).digest("base64url")
}

function verify(payload: string, token: string | null | undefined): boolean {
  const key = process.env.PULSE_LINK_SECRET
  if (!key || !token) return false
  const expected = Buffer.from(createHmac("sha256", key).update(payload).digest("base64url"))
  const given = Buffer.from(token)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

function signedParams(email: string): string {
  return new URLSearchParams({ e: encodeEmail(email), t: sign(unsubPayload(email)) }).toString()
}

export function rfpUnsubscribeLink(email: string): string {
  return `${APP}/alerts/unsubscribe?${signedParams(email)}`
}

/** Target of the List-Unsubscribe header. A GET to it redirects to the confirmation page. */
export function rfpOneClickUnsubscribeLink(email: string): string {
  return `${APP}/api/rfp-alerts/unsubscribe/one-click?${signedParams(email)}`
}

/** Returns the lowercased email when the pipeline alert unsubscribe token is valid, otherwise null. */
export function verifyRfpUnsubscribeToken(emailB64: string | null | undefined, token: string | null | undefined): string | null {
  const email = decodeEmail(emailB64)
  if (!email) return null
  return verify(unsubPayload(email), token) ? email : null
}
