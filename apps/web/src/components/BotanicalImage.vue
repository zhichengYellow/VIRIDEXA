<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { botanicalAsset, botanicalSrcset, showcaseCrop } from '../ui/botanical'
import { queueMediaLookup } from '../api/media-queue'
import UiIcon from './UiIcon.vue'
type Media={scientificName:string;author:string;license:string;sourceUrl:string;imageUrl:string;width:number;height:number}
const props = withDefaults(defineProps<{
  name?: string | null
  plantId?: number
  eager?: boolean
  caption?: boolean
  sizes?: string
}>(), { caption: true, sizes: '(max-width:700px) 100vw, 50vw' })

const figure = ref<HTMLElement>()
const failedStatic = ref(false)
const asset = computed(() => failedStatic.value ? undefined : botanicalAsset(props.name))
const media = ref<Media | null>(null)
let controller: AbortController | undefined
let observer: IntersectionObserver | undefined

function reset() {
  observer?.disconnect()
  observer = undefined
  controller?.abort()
}

async function load(plantId: number, name: string | null | undefined) {
  const request = new AbortController()
  controller = request
  try {
    const rows = await queueMediaLookup(request.signal, async () => {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)])
      const response = await fetch(`/api/v1/plants/${plantId}/media`, { signal })
      return response.ok ? await response.json() as Media[] : []
    })
    if (request.signal.aborted) return
    media.value = rows.find(row =>
      row.scientificName === name
      && ['CC0', 'CC-BY'].includes(row.license)
      && /^\/media\/[a-f0-9]{64}-full\.webp$/.test(row.imageUrl)
    ) ?? null
  } catch {
    // The local illustration or placeholder remains available.
  }
}

function observe() {
  reset()
  failedStatic.value = false
  media.value = null
  const { plantId, name } = props
  if (!plantId || !figure.value || showcaseCrop(name)) return
  if (props.eager || typeof IntersectionObserver === 'undefined') {
    void load(plantId, name)
    return
  }
  const current = new IntersectionObserver(entries => {
    if (observer !== current || !entries.some(entry => entry.isIntersecting)) return
    current.disconnect()
    observer = undefined
    void load(plantId, name)
  }, { rootMargin: '160px 0px' })
  observer = current
  observer.observe(figure.value)
}

onMounted(observe)
watch(() => [props.plantId, props.name, props.eager], observe)
onUnmounted(reset)

const srcset=computed(()=>{if(media.value){const base=media.value.imageUrl.replace(/-full\.webp$/, '');return `${base}-640.webp 640w, ${base}-960.webp 960w, ${media.value.imageUrl} ${media.value.width}w`}const image=asset.value;return image ? botanicalSrcset(image) : undefined})
</script>
<template><figure ref="figure" class="botanical-image" :class="{'is-plate':!media&&asset?.kind==='plate','is-unillustrated':!media&&!asset}"><img v-if="media||asset" :src="media?.imageUrl||asset!.file" :srcset="srcset" :sizes="sizes" :alt="`${media?.scientificName||asset?.species} · 植物图鉴插图`" :loading="eager?'eager':'lazy'" :fetchpriority="eager?'high':'auto'" :width="media?.width||asset?.width" :height="media?.height||asset?.height" decoding="async" @error="media?media=null:failedStatic=true"/><div v-else class="botanical-unillustrated"><UiIcon name="leaf" :size="60"/><span>BOTANICAL RECORD</span><small>暂无对应授权图像</small></div><figcaption v-if="media||(asset&&(caption||asset.variants))" :class="{'dynamic-media-credit':!!media||!!asset?.variants}"><a v-if="media&&caption" :href="media.sourceUrl" target="_blank" rel="noopener noreferrer">{{media.author}} · {{media.license}}</a><span v-else-if="media" :title="`${media.author} · ${media.license}`">{{media.author}} · {{media.license}}</span><a v-else-if="asset&&caption" :href="asset.url" target="_blank" rel="noopener noreferrer">{{asset.credit}} · {{asset.license}}</a><span v-else-if="asset" :title="`${asset.credit} · ${asset.license}`">{{asset.credit}} · {{asset.license}}</span><span>图鉴插图，非鉴定证据</span></figcaption></figure></template>
