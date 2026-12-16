"use client"

import { useEffect, useState } from "react"

export const ASK_INPUT_LABEL = "Ask a question about Global Mobility programs"
const ROTATE_MS = 3500
const FADE_MS = 300

function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function useRotatingExample(
  source: readonly string[] | undefined,
  active: boolean,
  intervalMs: number = ROTATE_MS,
) {
  // Shuffled after mount so the server and client render the same markup.
  const [examples, setExamples] = useState<string[] | null>(null)
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)
  const sourceKey = source?.join("\n") ?? ""

  useEffect(() => {
    setExamples(sourceKey ? shuffled(sourceKey.split("\n")) : null)
    setIndex(0)
  }, [sourceKey])

  useEffect(() => {
    if (!active || !examples) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex(0)
      setVisible(true)
      return
    }
    let fadeTimer: ReturnType<typeof setTimeout> | undefined
    const interval = setInterval(() => {
      setVisible(false)
      fadeTimer = setTimeout(() => {
        setIndex((i) => (i + 1) % examples.length)
        setVisible(true)
      }, FADE_MS)
    }, intervalMs)
    return () => {
      clearInterval(interval)
      if (fadeTimer) clearTimeout(fadeTimer)
      setVisible(true)
    }
  }, [active, examples, intervalMs])

  return { text: examples?.[index] ?? null, visible }
}
