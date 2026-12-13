<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{siteKey:string;action:'login'|'register'}>()
const emit = defineEmits<{token:[value:string];error:[]}>()
const host = ref<HTMLElement|null>(null)
const message = ref('正在加载安全验证…')
let widget:string|undefined
let timer:ReturnType<typeof setTimeout>|undefined
let disposed = false
let script:HTMLScriptElement|null = null

function fail() {
  if (disposed) return
  if (!window.turnstile) script?.remove()
  emit('error')
}

function ready() {
  // Only bound script loading. A visitor may need longer to solve the challenge.
  clearTimeout(timer)
  if (disposed || !host.value) return
  if (!window.turnstile) return fail()
  message.value = '请完成验证，验证通过后将自动继续。'
  try {
    widget = window.turnstile.render(host.value, {
      sitekey: props.siteKey, action: props.action,
      size: host.value.clientWidth < 300 ? 'compact' : 'flexible',
      retry: 'never', 'refresh-expired': 'manual', 'refresh-timeout': 'manual',
      callback: (token:string) => { if (!disposed && token) emit('token',token) },
      'expired-callback': fail, 'timeout-callback': fail, 'error-callback': fail,
    })
  } catch { fail() }
}

onMounted(() => {
  if (window.turnstile) return ready()
  script = document.querySelector<HTMLScriptElement>('script[data-viridexa-turnstile]') ?? document.createElement('script')
  script.addEventListener('load',ready,{once:true})
  script.addEventListener('error',fail,{once:true})
  timer = setTimeout(fail, 20000)
  if (!script.isConnected) {
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.dataset.viridexaTurnstile = 'true'
    document.head.append(script)
  }
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(timer)
  script?.removeEventListener('load',ready)
  script?.removeEventListener('error',fail)
  if (widget !== undefined) window.turnstile?.remove(widget)
})
declare global { interface Window { turnstile?:{render:(el:HTMLElement,opts:Record<string,unknown>)=>string;remove:(id:string)=>void} } }
</script>
<template><div class="turnstile-challenge"><div ref="host" class="turnstile-host"/><p role="status">{{message}}</p></div></template>
