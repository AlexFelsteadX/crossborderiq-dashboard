import "server-only"
import { createClient as createServiceClient } from "@supabase/supabase-js"

const SURVEY_GRANT_EVENTS = ["gwd-survey", "quick-benchmark"]
const PENDING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

// ilike treats % and _ as wildcards; escape them so the match is an exact,
// case-insensitive comparison on the member's own email.
function exactIlikePattern(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/**
 * True when the signed-in member completed the survey or quick benchmark in the
 * last 7 days. Combined with "no linked benchmark response", this means their
 * answers are still being reviewed. Both tables are service-role only, so every
 * query is scoped to this member's own id and email.
 */
export async function hasRecentSurveyCompletion(user: { id: string; email: string }): Promise<boolean> {
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const since = new Date(Date.now() - PENDING_WINDOW_MS).toISOString()
  const email = user.email.trim()

  const [grants, membership] = await Promise.all([
    email
      ? admin
          .from("premium_trial_grants")
          .select("event_id", { count: "exact", head: true })
          .ilike("email", exactIlikePattern(email))
          .in("event_id", SURVEY_GRANT_EVENTS)
          .gte("granted_at", since)
      : Promise.resolve({ count: 0 }),
    admin.from("memberships").select("survey_completed_at").eq("user_id", user.id).maybeSingle(),
  ])

  if ((grants.count ?? 0) > 0) return true
  const completedAt = membership.data?.survey_completed_at
  return Boolean(completedAt && new Date(completedAt).getTime() >= Date.now() - PENDING_WINDOW_MS)
}
