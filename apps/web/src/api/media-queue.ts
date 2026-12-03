const pending: Array<() => void> = []
let active = 0
const maxConcurrent = 2

function drain() {
  while (active < maxConcurrent && pending.length) pending.shift()!()
}

export function queueMediaLookup<T>(signal: AbortSignal, lookup: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const cancel = () => {
      const index = pending.indexOf(start)
      if (index !== -1) pending.splice(index, 1)
      reject(signal.reason)
    }
    const start = () => {
      signal.removeEventListener('abort', cancel)
      active++
      void Promise.resolve().then(lookup).then(resolve, reject).finally(() => {
        active--
        drain()
      })
    }
    signal.addEventListener('abort', cancel, { once: true })
    pending.push(start)
    drain()
  })
}
