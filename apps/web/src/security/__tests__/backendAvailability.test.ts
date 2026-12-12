import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkBackend } from '../backendAvailability.ts'

test('connection status distinguishes static deployment, cold or failed upstream, and live API', async () => {
  const original = globalThis.fetch
  const controller = new AbortController()
  try {
    const cases = [
      [new Response('<html>SPA</html>', { headers: { 'Content-Type': 'text/html' } }), 'unconfigured'],
      [Response.json({ code: 'BACKEND_NOT_CONFIGURED' }, { status: 503 }), 'unconfigured'],
      [Response.json({ code: 'BACKEND_UNAVAILABLE_OR_WAKING' }, { status: 504 }), 'unavailable'],
      [Response.json({}), 'unavailable'],
      [Response.json({ turnstileEnabled: false, turnstileMode: 'disabled', siteKey: '',
        registrationChallengeRequired: false, loginChallengeMode: 'progressive', proxyTrustConfigured: false }), 'ready'],
    ] as const
    for (const [response, expected] of cases) {
      globalThis.fetch = async (url, init) => {
        assert.equal(url, '/api/v1/security/meta')
        assert.equal(init?.signal, controller.signal)
        return response
      }
      assert.equal(await checkBackend(controller.signal), expected)
    }
  } finally {
    globalThis.fetch = original
  }
})
