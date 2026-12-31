/**
 * Lightweight per-limiter sliding-window rate limiter (in-memory).
 *
 * Each limiter instance maintains its OWN isolated bucket store so hitting
 * one endpoint (e.g., chat) never drains another limiter's quota (e.g.,
 * library password verification or Care Code pairing).
 *
 * For multi-region high-scale deployments, swap the store for Upstash Redis
 * without changing the public API.
 */

interface RateLimitEntry {
  timestamps: number[]
}

interface RateLimitOpts {
  /** Sliding window size in milliseconds (default: 60 s) */
  windowMs?: number
  /** Max requests per window (default: 30) */
  max?: number
}

export interface CheckResult {
  ok: boolean
  limit: number
  remaining: number
  retryAfterMs: number
}

export interface Limiter {
  check(key: string): CheckResult
}

const CLEANUP_INTERVAL_MS = 60_000
const MAX_STORE_KEYS = 10_000

export function rateLimit(opts: RateLimitOpts = {}): Limiter {
  const windowMs = opts.windowMs ?? 60_000
  const max = opts.max ?? 30
  const store = new Map<string, RateLimitEntry>()

  const cleanupTimer = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of store) {
      entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs)
      if (entry.timestamps.length === 0) store.delete(key)
    }
  }, CLEANUP_INTERVAL_MS)

  if (typeof cleanupTimer === 'object' && 'unref' in cleanupTimer) {
    cleanupTimer.unref()
  }

  return {
    check(key: string): CheckResult {
      const now = Date.now()
      const entry = store.get(key) ?? { timestamps: [] }

      entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs)

      if (entry.timestamps.length >= max) {
        const oldest = entry.timestamps[0]
        const retryAfterMs = Math.max(1000, windowMs - (now - oldest))
        return { ok: false, limit: max, remaining: 0, retryAfterMs }
      }

      // Cap map size so randomized-IP floods cannot exhaust serverless heap memory
      if (!store.has(key) && store.size >= MAX_STORE_KEYS) {
        const oldestKey = store.keys().next().value
        if (oldestKey !== undefined) store.delete(oldestKey)
      }

      entry.timestamps.push(now)
      store.set(key, entry)

      return { ok: true, limit: max, remaining: max - entry.timestamps.length, retryAfterMs: 0 }
    },
  }
}

// ── Pre-configured isolated limiters ──────────────────────────────────────

/** General API: 60 req/min per user/IP */
export const apiLimiter = rateLimit({ windowMs: 60_000, max: 60 })

/** AI Chat: 20 messages/min per user */
export const chatLimiter = rateLimit({ windowMs: 60_000, max: 20 })

/** Direct Care Messages: 25 messages/min per user */
export const messageLimiter = rateLimit({ windowMs: 60_000, max: 25 })

/** Report uploads: 10 per 5 min per user */
export const uploadLimiter = rateLimit({ windowMs: 300_000, max: 10 })

/** AI analysis (re-analyze): 5 per 5 min per user */
export const analysisLimiter = rateLimit({ windowMs: 300_000, max: 5 })

/** Library password verification: 5 attempts per 5 min (brute-force guard) */
export const passwordVerifyLimiter = rateLimit({ windowMs: 300_000, max: 5 })

/** Care Code acceptance: 10 attempts per 5 min (brute-force guard) */
export const inviteAcceptLimiter = rateLimit({ windowMs: 300_000, max: 10 })

/** Public guest analysis: 5 uploads per 10 min per IP */
export const publicAnalyzeLimiter = rateLimit({ windowMs: 600_000, max: 5 })
