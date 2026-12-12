import { isSecurityMeta } from './api.ts'

export type BackendState = 'ready' | 'unconfigured' | 'unavailable'

export async function checkBackend(signal: AbortSignal): Promise<BackendState> {
  try {
    const response = await fetch('/api/v1/security/meta', {
      headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    })
    const contentType = response.headers.get('content-type') || ''
    if (response.ok && contentType.includes('text/html')) return 'unconfigured'
    if (!contentType.includes('json')) return 'unavailable'
    const data = await response.json()
    if (response.ok && isSecurityMeta(data)) return 'ready'
    return response.status === 503 && data?.code === 'BACKEND_NOT_CONFIGURED'
      ? 'unconfigured' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}
