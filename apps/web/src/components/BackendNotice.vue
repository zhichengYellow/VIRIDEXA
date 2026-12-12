<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { checkBackend, type BackendState } from '../security/backendAvailability'
const state = ref<BackendState>('ready'), checking = ref(false)
let controller: AbortController | undefined
let timer: ReturnType<typeof setTimeout> | undefined
async function check() {
  controller?.abort()
  clearTimeout(timer)
  const current = new AbortController()
  controller = current
  checking.value = true
  timer = setTimeout(() => current.abort(), 28_000)
  const result = await checkBackend(current.signal)
  if (controller !== current) return
  clearTimeout(timer)
  state.value = result
  checking.value = false
}
onMounted(check)
onUnmounted(() => { controller?.abort(); controller = undefined; clearTimeout(timer) })
</script>
<template>
  <aside v-if="state !== 'ready'" class="backend-notice" role="status" aria-label="后端连接状态">
    <div>
      <strong>{{ state === 'unconfigured' ? '当前站点未连接查询服务' : '查询服务暂未响应' }}</strong>
      <p v-if="state === 'unconfigured'">仍可浏览精选作物图片。实时检索需要为当前站点配置 API 转发。</p>
      <p v-else>云端服务可能正在启动。可先浏览精选作物图片，稍后重新检查连接。</p>
    </div>
    <button type="button" :disabled="checking" @click="check">{{ checking ? '检查中…' : '重新检查连接' }}</button>
  </aside>
</template>
<style scoped>
.backend-notice{margin:1rem auto;padding:1rem 1.25rem;max-width:1200px;display:flex;align-items:center;gap:1rem;background:#eef1e6;border:1px solid #d4decc;border-radius:12px;color:#304a39;font-size:.85rem;line-height:1.7}.backend-notice p{margin:.3rem 0 0}.backend-notice button{flex-shrink:0;border:1px solid #6c826a;border-radius:6px;padding:.5rem .7rem;background:transparent;color:inherit;cursor:pointer}.backend-notice button:focus-visible{outline:2px solid #304a39;outline-offset:3px}@media(max-width:700px){.backend-notice{margin:.8rem;flex-direction:column;align-items:flex-start}}
</style>
