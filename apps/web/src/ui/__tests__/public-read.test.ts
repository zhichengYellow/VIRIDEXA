import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicReadMessage, recoverPublicRead } from '../../api/public-read.ts'

test('a public query is replayed once once the connection recovers', async () => {
  let calls = 0
  const result = await recoverPublicRead(async () => {
    if (++calls === 1) throw Object.assign(new Error('warming'), { status: 503 })
    return ['Helianthus annuus']
  }, new AbortController().signal, async () => 'ready')
  assert.equal(calls, 2)
  assert.deepEqual(result, ['Helianthus annuus'])
})

test('recovery does not replay denied or abandoned queries and timeout copy stays friendly', async () => {
  const denied = Object.assign(new Error('forbidden'), { status: 403 })
  const controller = new AbortController()
  const timeout = new DOMException('signal timed out', 'TimeoutError')
  await assert.rejects(recoverPublicRead(async () => { throw denied }, controller.signal, async () => {
    assert.fail('permission failure must not start recovery')
  }), denied)
  let calls = 0
  await assert.rejects(recoverPublicRead(async () => {
    calls++
    throw timeout
  }, controller.signal, async () => {
    controller.abort()
    return 'ready'
  }), { name: 'AbortError' })
  assert.equal(calls, 1)
  assert.equal(publicReadMessage(timeout, '请稍后重试'), '请稍后重试')
})
