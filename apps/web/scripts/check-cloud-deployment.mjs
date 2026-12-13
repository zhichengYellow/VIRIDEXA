// Read-only acceptance check for public endpoints.
import { readFile } from 'node:fs/promises'

function publicOrigin(argument) {
  const url = new URL(argument)
  if (url.protocol !== 'https:' || url.href !== url.origin + '/') {
    throw new Error('Use the public HTTPS origin without a path')
  }
  return url.origin
}

async function request(origin, path, expectedType, timeout = 20_000) {
  const response = await fetch(origin + path, {
    redirect: 'error',
    cache: 'no-store',
    headers: { 'User-Agent': 'VIRIDEXA-Deployment-Check/1.0' },
    signal: AbortSignal.timeout(timeout),
  })
  const type = response.headers.get('content-type') || 'missing Content-Type'
  const bytes = Buffer.from(await response.arrayBuffer())
  if (response.status !== 200 || !type.includes(expectedType)) {
    const cloudflareError = /^error code: (\d+)/i.exec(bytes.subarray(0, 48).toString())
    const workerError = type.includes('json') ? readJson(bytes)?.code : null
    const code = typeof workerError === 'string' && /^[A-Z0-9_]+$/.test(workerError)
      ? ' · ' + workerError : cloudflareError ? ' · Cloudflare ' + cloudflareError[1] : ''
    throw new Error(`HTTP ${response.status} · ${type}${code} · expected 200 ${expectedType}`)
  }
  return bytes
}

function readJson(bytes) {
  try { return JSON.parse(bytes) } catch { return null }
}

async function check(label, run) {
  const started = performance.now()
  try {
    await run()
    console.log(`PASS ${label} (${Math.round(performance.now() - started)} ms)`)
    return true
  } catch (error) {
    const reason = error?.name === 'TimeoutError'
      ? 'request timed out · cold start or network not confirmed'
      : error?.message || 'request failed'
    const code = error?.cause?.code
    const transport = typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? ` · ${code}` : ''
    console.error(`FAIL ${label} (${Math.round(performance.now() - started)} ms) · ${reason}${transport}`)
    return false
  }
}

async function health(origin, timeout) {
  const bytes = await request(origin, '/actuator/health', 'json', timeout)
  if (readJson(bytes)?.status !== 'UP') throw new Error('Health response is not UP')
}

try {
  const frontend = publicOrigin(process.argv[2])
  const backend = publicOrigin(process.argv[3])
  const crops = JSON.parse(await readFile(new URL('../src/ui/showcase-crops.json', import.meta.url), 'utf8'))
  const plant = crops.find(crop => crop.species === 'Helianthus annuus')
  const params = new URLSearchParams({ query: plant.nameZh, limit: '12' })
  const detailPath = `/plants/${plant.id}`

  // Static assets are independent of Render. Check them even if the API is down.
  const staticChecks = Promise.all([
    check('Cloudflare detail deep link', () => request(frontend, detailPath, 'text/html')),
    ...crops.map(crop => check(`Cloudflare image · ${crop.nameZh}`, async () => {
      const image = await request(frontend, crop.file, 'image/webp')
      if (image.subarray(0, 4).toString() !== 'RIFF' || image.subarray(8, 12).toString() !== 'WEBP') {
        throw new Error('Response does not contain a WebP signature')
      }
    })),
  ])
  // Allow the direct health request to warm the service before testing the Worker.
  const originReady = await check('Render direct health', () => health(backend, 70_000))
  const apiChecks = await Promise.all([
    ...(frontend === backend ? [] : [check('Cloudflare proxied health', () => health(frontend, 20_000))]),
    check('Cloudflare sunflower search', async () => {
      const data = readJson(await request(frontend, '/api/v1/plants?' + params, 'json'))
      if (!Array.isArray(data?.items) ||
        !data.items.some(row => row.id === plant.id && row.scientificName === plant.species)) {
        throw new Error('Expected sunflower record is absent')
      }
    }),
    check('Cloudflare sunflower detail API', async () => {
      const detail = readJson(await request(frontend, '/api/v1' + detailPath, 'json'))
      if (detail?.scientificName !== plant.species) throw new Error('Unexpected plant identity')
    }),
  ])
  const results = [originReady, ...await staticChecks, ...apiChecks]
  console.log(`Completed: ${results.filter(Boolean).length}/${results.length} checks passed`)
  process.exitCode = results.every(Boolean) ? 0 : 1
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : 'invalid deployment check'}`)
  process.exitCode = 1
}
