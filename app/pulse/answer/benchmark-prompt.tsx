"use client";

import { BarChart3, Loader2 } from "lucide-react";

export const benchmarkQuestionFor = (weeklyQuestion: string) =>
  `What does the CBIQ benchmark show about this: ${weeklyQuestion.trim()}`;

interface Props {
  email: string;
  busy: boolean;
  sending: boolean;
  disabled: boolean;
  onContinue: () => void;
}

export function BenchmarkPrompt({
  email,
  busy,
  sending,
  disabled,
  onContinue,
}: Props) {
  return (
    <section
      aria-labelledby="pulse-benchmark-title"
      className="mt-6 flex gap-4 rounded-xl border border-brand-teal/40 border-l-4 border-l-brand-teal bg-brand-teal/5 p-5 shadow-sm md:p-6"
    >
      <BarChart3
        className="mt-1 hidden size-6 shrink-0 text-brand-teal sm:block"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="pulse-benchmark-title"
            className="text-lg font-bold leading-snug text-slate-100 text-balance"
          >
            That is what leaders said this week. See what the full benchmark
            says.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300 text-pretty">
            Your answer sits alongside the CBIQ benchmark of Global Mobility
            leaders. One click and we will show you what it says on this topic.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onContinue}
            disabled={disabled}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-teal px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-teal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-fit"
          >
            {busy && (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            )}
            Show me the benchmark
          </button>
          <p
            className="text-xs text-slate-400"
            role={busy ? "status" : undefined}
          >
            {sending
              ? `Sending a sign-in code to ${email}`
              : busy
                ? "Opening CBIQ"
                : "We will email you a sign-in code. No password."}
          </p>
        </div>
      </div>
    </section>
  );
}
