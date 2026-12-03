import assert from 'node:assert/strict'
import test from 'node:test'
import { queueMediaLookup } from '../../api/media-queue.ts'

test('media lookups run two at a time and discard canceled cards before requesting them', async () => {
  const signal = new AbortController().signal
  const canceled = new AbortController()
  const started: number[] = []
  const release = new Map<number, () => void>()
  const lookup = (id: number, request = signal) => queueMediaLookup(request, () => {
    started.push(id)
    return new Promise<void>(resolve => release.set(id, resolve))
  })

  const first = lookup(1)
  const second = lookup(2)
  const dropped = assert.rejects(lookup(3, canceled.signal), { name: 'AbortError' })
  const next = lookup(4)
  canceled.abort()
  await dropped
  assert.deepEqual(started, [1, 2])

  release.get(1)!()
  await first
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(started, [1, 2, 4])

  release.get(2)!()
  release.get(4)!()
  await Promise.all([second, next])
})
