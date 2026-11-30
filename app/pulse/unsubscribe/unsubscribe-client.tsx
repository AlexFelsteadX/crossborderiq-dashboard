"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PulseCard } from "../pulse-card"

type Status = "idle" | "pending" | "done" | "error"

export function UnsubscribeClient({ e, t }: { e: string; t: string }) {
  const [status, setStatus] = useState<Status>("idle")

  async function unsubscribe() {
    setStatus("pending")
    try {
      const res = await fetch("/api/pulse/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ e, t }),
      })
      setStatus(res.ok ? "done" : "error")
    } catch {
      setStatus("error")
    }
  }

  if (status === "done") {
    return (
      <PulseCard>
        <h1 className="text-xl font-semibold text-slate-50" role="status">
          You have been unsubscribed from the weekly question.
        </h1>
      </PulseCard>
    )
  }

  return (
    <PulseCard>
      <h1 className="text-xl font-semibold text-slate-50 text-balance">Stop receiving the weekly question?</h1>
      {status === "error" && (
        <p className="mt-3 text-sm text-red-300" role="alert">
          We could not unsubscribe you just now. Please try again.
        </p>
      )}
      <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={unsubscribe} disabled={status === "pending"}>
        {status === "pending" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Unsubscribe
      </Button>
    </PulseCard>
  )
}
