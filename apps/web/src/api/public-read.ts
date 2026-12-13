import type { BackendState } from '../security/backendAvailability'

export function isTransientReadFailure(cause: unknown) {
  if (cause instanceof TypeError) return true
  if (!(cause instanceof Error)) return false
  if (cause.name === 'TimeoutError') return true
  const error = cause as Error & { status?: number; code?: string }
  return error.code !== 'BACKEND_NOT_CONFIGURED' && [502, 503, 504].includes(error.status ?? 0)
}

/** Replay a public read at most once after the shared connection check succeeds. */
export async function recoverPublicRead<T>(
  read: () => Promise<T>,
  signal: AbortSignal,
  recover: () => Promise<BackendState>,
): Promise<T> {
  signal.throwIfAborted()
  try {
    return await read()
  } catch (cause) {
    if (signal.aborted || !isTransientReadFailure(cause)) throw cause
    if (await recover() !== 'ready') throw cause
    signal.throwIfAborted()
    return read()
  }
}

export function publicReadMessage(cause: unknown, fallback: string) {
  return isTransientReadFailure(cause) ? fallback : cause instanceof Error ? cause.message : fallback
}
