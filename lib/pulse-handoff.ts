// Carries the weekly question member from /pulse/answer through /login to the dashboard
// in sessionStorage, so neither the email nor their question ever appears in a URL.

const SIGN_IN_KEY = "cbiq:pulse-sign-in"
const ASK_KEY = "cbiq:pending-ask"
const MAX_AGE_MS = 30 * 60 * 1000
export const MAX_PENDING_ASK_CHARS = 1000

export interface PulseSignInHandoff {
  email: string
  codeSent: boolean
}

interface Stored<T> {
  value: T
  at: number
}

function write<T>(key: string, value: T) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ value, at: Date.now() } satisfies Stored<T>))
  } catch {
    // Storage unavailable: the member falls back to typing their email.
  }
}

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Stored<T>
    if (!parsed || typeof parsed.at !== "number" || Date.now() - parsed.at > MAX_AGE_MS) {
      sessionStorage.removeItem(key)
      return null
    }
    return parsed.value
  } catch {
    return null
  }
}

function remove(key: string) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}

export const savePulseSignIn = (handoff: PulseSignInHandoff) => write(SIGN_IN_KEY, handoff)

export function readPulseSignIn(): PulseSignInHandoff | null {
  const value = read<PulseSignInHandoff>(SIGN_IN_KEY)
  return value && typeof value.email === "string" && value.email.includes("@") ? value : null
}

export const clearPulseSignIn = () => remove(SIGN_IN_KEY)

export const savePendingAsk = (question: string) => write(ASK_KEY, question.slice(0, MAX_PENDING_ASK_CHARS))

export const clearPendingAsk = () => remove(ASK_KEY)

export const hasPendingAsk = () => typeof read<string>(ASK_KEY) === "string"

/** Reads the pending question once and clears it, so it is only ever sent one time. */
export function takePendingAsk(): string | null {
  const value = read<string>(ASK_KEY)
  remove(ASK_KEY)
  return typeof value === "string" && value.trim() ? value.trim() : null
}
