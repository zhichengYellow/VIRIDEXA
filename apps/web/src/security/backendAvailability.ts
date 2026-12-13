import { isSecurityMeta, type SecurityMeta } from './api.ts'

export type BackendState = 'ready' | 'unconfigured' | 'unavailable'
type BackendProbe = { state: 'ready'; security: SecurityMeta } | { state: 'unconfigured' | 'unavailable' }

export async function checkBackend(signal: AbortSignal): Promise<BackendProbe> {
  try {
    const response = await fetch('/api/v1/security/meta', {
      headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    })
    const contentType = response.headers.get('content-type') || ''
    if (response.ok && contentType.includes('text/html')) return { state: 'unconfigured' }
    if (!contentType.includes('json')) return { state: 'unavailable' }
    const data = await response.json()
    if (response.ok && isSecurityMeta(data)) return { state: 'ready', security: data }
    return { state: response.status === 503 && data?.code === 'BACKEND_NOT_CONFIGURED'
      ? 'unconfigured' : 'unavailable' }
  } catch {
    return { state: 'unavailable' }
  }
}
