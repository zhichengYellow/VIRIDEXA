import { defineStore } from 'pinia'
import { ref } from 'vue'
import { checkBackend, type BackendState } from '../security/backendAvailability'
import type { SecurityMeta } from '../security/api'

const wakeBudgetMs = 90_000
const probeTimeoutMs = 12_000
const probeIntervalMs = 4_000

export const useBackendStore = defineStore('backend', () => {
  const state = ref<BackendState | 'checking' | 'warming'>('checking')
  const security = ref<SecurityMeta | null>(null)
  let pending: Promise<BackendState> | undefined

  function check(): Promise<BackendState> {
    if (pending) return pending
    state.value = 'checking'
    security.value = null
    pending = (async () => {
      const deadline = performance.now() + wakeBudgetMs
      while (performance.now() < deadline) {
        const remaining = deadline - performance.now()
        const result = await checkBackend(AbortSignal.timeout(Math.ceil(Math.min(probeTimeoutMs, remaining))))
        if (result.state === 'ready') {
          security.value = result.security
          return result.state
        }
        if (result.state === 'unconfigured') return result.state
        if (performance.now() >= deadline) break
        state.value = 'warming'
        await new Promise(resolve => setTimeout(resolve,
          Math.max(0, Math.min(probeIntervalMs, deadline - performance.now()))))
      }
      return 'unavailable' as const
    })().then(result => {
      state.value = result
      return result
    }).finally(() => { pending = undefined })
    return pending
  }

  function recover() {
    // After the wake budget expires, only an explicit user check starts another window.
    if (state.value === 'unavailable' || state.value === 'unconfigured') return Promise.resolve(state.value)
    return check()
  }

  return { state, security, check, recover }
})
