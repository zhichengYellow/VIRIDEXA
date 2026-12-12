// Forward fixed-origin API traffic while serving the Vue site from Static Assets.
const healthPath = '/actuator/health'
const maxBodyBytes = 64 * 1024
const retryAfter = '10'

function jsonError(status, code) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  if ([503, 504].includes(status) && code !== 'BACKEND_NOT_CONFIGURED') {
    headers['Retry-After'] = retryAfter
  }
  return Response.json({ code }, { status, headers })
}

function upstreamOrigin(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && /^[a-z0-9-]+\.onrender\.com$/.test(url.hostname)
        && !url.port && !url.username && !url.password
        && url.pathname === '/' && !url.search && !url.hash) return url.origin
  } catch {
    // A missing or malformed deployment variable has no upstream.
  }
  return null
}

function forwardedHeaders(request) {
  const headers = new Headers(request.headers)
  const connectionHeaders = (headers.get('connection') || '').split(',')
  const excluded = new Set(['host', 'forwarded', 'connection', 'content-length',
    ...connectionHeaders.map(name => name.trim().toLowerCase())])
  for (const name of [...headers.keys()]) {
    if (excluded.has(name) || /^(x-forwarded-|cf-|x-viridexa-)/.test(name)) headers.delete(name)
  }
  headers.set('Cache-Control', 'no-store')
  return headers
}

async function readBody(body) {
  const reader = body.getReader()
  const chunks = []
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBodyBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

async function healthResponse(response) {
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('json')) {
    return jsonError(response.ok ? 502 : 503, 'BACKEND_UNAVAILABLE_OR_WAKING')
  }
  const result = await response.json().catch(() => null)
  if (response.ok && result?.status === 'UP') {
    return Response.json({ status: 'UP' }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return jsonError(503, result?.status === 'DOWN' || result?.status === 'OUT_OF_SERVICE'
    ? 'BACKEND_UNHEALTHY' : 'BACKEND_UNAVAILABLE_OR_WAKING')
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const health = url.pathname === healthPath
    const api = url.pathname === '/api' || url.pathname.startsWith('/api/')
    if (!health && !api) return env.ASSETS.fetch(request)
    const methods = health ? ['GET'] : ['GET', 'HEAD', 'POST', 'OPTIONS']
    if (!methods.includes(request.method)) return jsonError(405, 'METHOD_NOT_ALLOWED')
    const upstream = upstreamOrigin(env.API_ORIGIN)
    if (!upstream) return jsonError(503, 'BACKEND_NOT_CONFIGURED')

    try {
      const body = request.body ? await readBody(request.body) : undefined
      if (body === null) return jsonError(413, 'REQUEST_TOO_LARGE')
      const response = await fetch(upstream + url.pathname + (health ? '' : url.search), {
        method: request.method,
        headers: health ? { Accept: 'application/json', 'Cache-Control': 'no-store' } : forwardedHeaders(request),
        body,
        redirect: 'manual',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(health ? 65_000 : 25_000)]),
      })
      // Redirects must never carry an authenticated request to another origin.
      if (response.status >= 300 && response.status < 400) return jsonError(502, 'BACKEND_REDIRECT_REFUSED')
      if (health) return await healthResponse(response)
      if (response.headers.get('content-type')?.includes('text/html')) {
        return response.status === 503
          ? jsonError(503, 'BACKEND_UNAVAILABLE_OR_WAKING')
          : jsonError(502, 'BACKEND_INVALID_RESPONSE')
      }
      const headers = new Headers(response.headers)
      headers.set('Cache-Control', 'no-store')
      headers.set('X-Content-Type-Options', 'nosniff')
      headers.delete('server')
      headers.delete('x-powered-by')
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return jsonError(504, 'BACKEND_UNAVAILABLE_OR_WAKING')
    }
  },
}
