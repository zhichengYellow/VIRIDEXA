<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useBackendStore } from '../stores/backend'
const backend = useBackendStore()
onMounted(() => { void backend.check() })
</script>
<template>
  <aside v-if="backend.state !== 'ready' && backend.state !== 'checking'" class="backend-notice"
    role="status" aria-label="后端连接状态">
    <div>
      <strong v-if="backend.state === 'warming'">植物档案馆正在苏醒</strong>
      <strong v-else-if="backend.state === 'unconfigured'">当前站点未连接查询服务</strong>
      <strong v-else>查询服务暂未响应</strong>
      <p v-if="backend.state === 'warming'">正在重新连接云端资料。连接恢复后，会自动继续当前的植物查询。</p>
      <p v-else>实时资料暂不可用，仍可浏览精选作物的授权图片。</p>
    </div>
    <RouterLink to="/explore">浏览馆藏</RouterLink>
    <button v-if="backend.state !== 'warming'" type="button" @click="backend.check()">重新检查连接</button>
  </aside>
</template>
<style scoped>
.backend-notice{margin:1rem auto;padding:1rem 1.25rem;max-width:1200px;display:flex;align-items:center;gap:1rem;background:#eef1e6;border:1px solid #d4decc;border-radius:12px;color:#304a39;font-size:.85rem;line-height:1.7}.backend-notice p{margin:.3rem 0 0}.backend-notice button{flex-shrink:0;border:1px solid #6c826a;border-radius:6px;padding:.5rem .7rem;background:transparent;color:inherit;cursor:pointer}.backend-notice button:focus-visible{outline:2px solid #304a39;outline-offset:3px}@media(max-width:700px){.backend-notice{margin:.8rem;flex-direction:column;align-items:flex-start}}
</style>
