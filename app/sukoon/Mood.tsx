'use client'
import { useEffect, useRef } from 'react'
import { alpha, noise, TAU } from './art/core'
import type { Mood as M } from './content'

/** A feeling drawn as a loop of string: calm ones drift, loud ones jitter and spike. */
export function Mood({ mood, seed, still }: { mood: M; seed: number; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext('2d'); if (!cv || !c) return
    const d = Math.min(2, window.devicePixelRatio || 1), S = 56; cv.width = cv.height = S * d
    let raf = 0, on = true
    const draw = (now: number) => {
      const t = now / 1000 * mood.speed + seed * 9
      c.setTransform(d, 0, 0, d, S * d / 2, S * d / 2); c.clearRect(-S, -S, S * 2, S * 2)
      for (let r = 0; r < mood.rings; r++) {
        const R = 21 - r * (15 / mood.rings); c.beginPath()
        for (let i = 0; i <= 72; i++) {
          const a = i / 72 * TAU, w = noise(Math.cos(a) * 1.5 + t * 0.55 + r * 0.4 + 20, seed) + noise(Math.sin(a) * 1.5 - t * 0.4 + r * 0.3 + 40, seed + 3)
          const sp = mood.spike * Math.pow(Math.abs(Math.sin(a * 4.5 + t * 0.3 + r)), 5) * 6 * (0.6 + 0.4 * noise(t * 2 + i * 0.1, seed))
          const q = R + w * mood.wob * 3.2 + sp; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q)
        }
        c.closePath(); if (!r) { c.fillStyle = alpha(mood.tint, 0.14); c.fill() } c.strokeStyle = alpha(mood.tint, 0.95 - r * 0.1); c.lineWidth = 1.7; c.stroke()
      }
      if (on && !still) raf = requestAnimationFrame(draw)
    }
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(draw) }); io.observe(cv)
    return () => { io.disconnect(); on = false; cancelAnimationFrame(raf) }
  }, [mood, seed, still])
  return <canvas ref={ref} aria-hidden="true" />
}
