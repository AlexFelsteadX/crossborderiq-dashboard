"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { OVERVIEW_ASK_EXAMPLES } from "@/lib/ask-examples";
import {
  ASK_INPUT_LABEL,
  useRotatingExample,
} from "@/components/dashboard/use-rotating-example";
import {
  MAX_PENDING_ASK_CHARS,
  clearPendingAsk,
  savePendingAsk,
  savePulseSignIn,
} from "@/lib/pulse-handoff";
import { BenchmarkPrompt, benchmarkQuestionFor } from "./benchmark-prompt";

const OVERVIEW_PATH = "/premium-dashboard";
const COMMUNITY_PATH = "/premium-dashboard?tab=community";
const STEP_TIMEOUT_MS = 10_000;

type Busy = "ask" | "benchmark" | "community" | null;

export function AskTheMarket({
  email,
  weeklyQuestion,
}: {
  email: string;
  weeklyQuestion?: string;
}) {
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const example = useRotatingExample(
    OVERVIEW_ASK_EXAMPLES,
    !focused && input === "" && !busy,
  );

  // A browser that is already signed in continues as that account, whichever email
  // the link carries: the question is asked under that member's own allowance and
  // tier, and nobody is signed out. Otherwise a code is requested for the email
  // verified from the signed link only, so a forwarded link sends the code to its
  // original owner and the holder gains nothing.
  const continueToPlatform = async (
    question: string | null,
    source: Busy = question ? "ask" : "community",
  ) => {
    setBusy(source);
    const next = question ? OVERVIEW_PATH : COMMUNITY_PATH;
    const loginUrl = `/login?from=pulse&next=${encodeURIComponent(next)}`;
    if (question) savePendingAsk(question);
    else clearPendingAsk();

    let finished = false;
    let timer: number | undefined;
    const go = (url: string) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      window.location.assign(url);
    };
    const fallbackToSignIn = () => {
      if (finished) return;
      savePulseSignIn({ email, codeSent: false });
      setSendingCode(false);
      setBusy(null);
      go(loginUrl);
    };
    timer = window.setTimeout(fallbackToSignIn, STEP_TIMEOUT_MS);

    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      if (finished) return;
      if (data.session) {
        go(next);
        return;
      }

      setSendingCode(true);
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (finished) return;
      if (error) {
        fallbackToSignIn();
        return;
      }
      savePulseSignIn({ email, codeSent: true });
      go(loginUrl);
    } catch {
      fallbackToSignIn();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const question = input.trim();
    if (!question) {
      inputRef.current?.focus();
      return;
    }
    void continueToPlatform(question);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229))
      e.preventDefault();
  };

  const showExample = !focused && input === "" && !busy && example.text;

  const benchmarkQuestion = weeklyQuestion?.trim()
    ? benchmarkQuestionFor(weeklyQuestion)
    : null;

  return (
    <>
      {benchmarkQuestion && (
        <BenchmarkPrompt
          email={email}
          busy={busy === "benchmark"}
          sending={busy === "benchmark" && sendingCode}
          disabled={busy !== null}
          onContinue={() => {
            if (!busy) void continueToPlatform(benchmarkQuestion, "benchmark");
          }}
        />
      )}
      <div className="mt-8 border-t border-slate-700/50 pt-6">
        <h2 className="text-lg font-semibold text-slate-50">
          Or ask your own question
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">
          Have a question of your own? Ask it and see what Global Mobility
          leaders say.
        </p>

        <form onSubmit={onSubmit} className="mt-4">
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              aria-label={ASK_INPUT_LABEL}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              maxLength={MAX_PENDING_ASK_CHARS}
              disabled={busy !== null}
              placeholder={focused || !example.text ? ASK_INPUT_LABEL : ""}
              className="block h-12 w-full rounded-lg bg-slate-100 pl-4 pr-24 text-sm text-brand-navy placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-2 disabled:opacity-70"
            />
            {showExample && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-4 right-24 flex items-center truncate text-sm text-slate-500 transition-opacity duration-300 motion-reduce:transition-none ${
                  example.visible ? "opacity-100" : "opacity-0"
                }`}
              >
                <span className="truncate">{example.text}</span>
              </span>
            )}
            <button
              type="submit"
              disabled={busy !== null}
              className="absolute right-1.5 top-1.5 inline-flex h-9 items-center gap-2 rounded-md bg-brand-teal px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === "ask" && (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              )}
              Ask
            </button>
          </div>
        </form>

        <button
          type="button"
          onClick={() => void continueToPlatform(null)}
          disabled={busy !== null}
          className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-brand-teal underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal disabled:opacity-60"
        >
          {busy === "community" && (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          )}
          See what else leaders are asking
        </button>

        {busy && busy !== "benchmark" && (
          <p className="mt-3 text-xs text-slate-400" role="status">
            {sendingCode ? `Sending a sign-in code to ${email}` : "Opening CBIQ"}
          </p>
        )}
      </div>
    </>
  );
}
