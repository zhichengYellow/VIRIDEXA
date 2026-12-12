// Read-only public smoke check. No cloud account, API key, or database credentials needed.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

function publicOrigin(argument) {
  const url = new URL(argument)
  assert.equal(url.protocol, 'https:')
  assert.equal(url.href, url.origin + '/', 'Pass the public HTTPS origin without a path')
  return url.origin
}

async function request(origin, path, contentType, timeout = 20_000) {
  const started = performance.now()
  const response = await fetch(origin + path, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
  })
  const bytes = Buffer.from(await response.arrayBuffer())
  console.log(`${new URL(origin).hostname} ${path} ${response.status} ${Math.round(performance.now() - started)} ms`)
  assert.equal(response.status, 200, `Failed: ${path}`)
  assert.ok(response.headers.get('content-type')?.includes(contentType), `Unexpected response: ${path}`)
  return bytes
}

try {
  const frontend = publicOrigin(process.argv[2])
  const backend = publicOrigin(process.argv[3])
  const crops = JSON.parse(await readFile(new URL('../src/ui/showcase-crops.json', import.meta.url), 'utf8'))
  const plant = crops.find(crop => crop.species === 'Helianthus annuus')
  const status = '/actuator/health'
  for (const origin of new Set([backend, frontend])) {
    const result = JSON.parse(await request(origin, status, 'json', 70_000))
    assert.equal(result.status, 'UP', `${origin} is not healthy`)
  }
  const params = new URLSearchParams({ query: plant.nameZh, limit: '12' })
  const search = JSON.parse(await request(frontend, '/api/v1/plants?' + params, 'json'))
  assert.ok(search.items.some(row => row.id === plant.id && row.scientificName === plant.species),
    'Sunflower is absent from the search response')
  await request(frontend, `/plants/${plant.id}`, 'text/html')
  const detail = JSON.parse(await request(frontend, `/api/v1/plants/${plant.id}`, 'json'))
  assert.equal(detail.scientificName, plant.species)
  const image = await request(frontend, plant.file, 'image/webp')
  assert.equal(image.subarray(0, 4).toString(), 'RIFF')
  assert.equal(image.subarray(8, 12).toString(), 'WEBP')
  console.log('PASS: public health, sunflower search, detail deep link, directory record and licensed WebP')
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : 'public deployment check failed'}`)
  process.exitCode = 1
}
