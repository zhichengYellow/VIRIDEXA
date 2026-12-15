<script setup lang="ts">
import { computed } from 'vue'
import names from '../ui/showcase-names.json'
import evidence from '../ui/showcase-evidence.json'
import { showcaseCrops } from '../ui/botanical'
import UiIcon from './UiIcon.vue'

const props = defineProps<{ plantId?:number; scientificName?:string }>()
const checks = computed(() => showcaseCrops.flatMap(crop => {
  if (props.plantId !== undefined && (crop.id !== props.plantId || crop.species !== props.scientificName)) return []
  const entry = names.entries.find(n => n.id === crop.id && n.species === crop.species)
  if (!entry) return []
  const rows = evidence.flatMap(source => {
    const item = Object.entries(source.rows).find(([species]) => species === entry.species)?.[1]
    return item ? [{...item,archive:source.archive,hash:source.sha256}] : []
  })
  return [{crop,entry,rows}]
}))
</script>

<template>
  <section v-if="checks.length" id="crop-evidence" class="crop-check" aria-label="作物来源核对">
    <header><UiIcon name="check"/><h2>{{plantId ? '名称与形态来源核对' : '五种作物的来源核对'}}</h2><small>2026-12-15 · 核对快照</small></header>
    <p>中国生物物种名录与 WFO 按种级学名匹配。形态记录与原文件逐行比对，仅说明数据转录一致，未经具名人工审核。</p>
    <details v-for="{crop,entry,rows} in checks" :key="crop.id">
      <summary>
        <img v-if="!plantId" loading="lazy" :src="crop.file" alt="" width="48" height="48">
        <span><b>{{crop.nameZh}}</b> · 名录名 {{entry.name}}<i>{{entry.species}} {{entry.author}}</i></span>
        <strong>双名录匹配 · {{rows.length}} 条形态记录</strong>
      </summary>
      <div class="crop-proof">
        <p>中国生物物种名录 2022 · {{entry.sheet}} 第 {{entry.row}} 行 · {{entry.code}}</p>
        <p>World Flora Online · {{names.wfoVersion}} · <a :href="'https://list.worldfloraonline.org/'+entry.wfo+'-'+names.wfoVersion" target="_blank" rel="noopener noreferrer">{{entry.wfo}} ↗</a></p>
        <p v-for="row in rows" :key="row.record">
          {{row.archive}} / resource.csv · 第 {{row.row}} 条（含表头） · {{row.fields}} 个非空性状字段
          <RouterLink :to="{path:'/knowledge-graph',query:{nodeId:'candidate:'+row.record}}">查看来源节点 →</RouterLink>
        </p>
        <small>两份文件可能收录同一观察，不能据此认定有两次独立研究。</small>
        <details><summary>查看文件 SHA-256</summary>
          <p>中国名录 · {{names.colSha256}}</p><p>WFO · {{names.wfoSha256}}</p>
          <p v-for="row in rows" :key="row.archive">{{row.archive}} · {{row.hash}}</p>
        </details>
        <p v-if="!plantId"><RouterLink :to="'/plants/'+crop.id">打开图鉴 →</RouterLink> · <a :href="crop.url" target="_blank" rel="noopener noreferrer">{{crop.credit}} · {{crop.license}} ↗</a></p>
      </div>
    </details>
  </section>
</template>

<style scoped>
.crop-check{margin:1.5rem auto;padding:clamp(1rem,3vw,2rem);background:#eef3e9;color:#214536;border-radius:16px;font-size:.92rem;line-height:1.6;overflow-wrap:anywhere}
.crop-check header,.crop-check summary{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}
.crop-check h2{margin:0;font-size:1.25rem}
.crop-check header small,.crop-check strong{margin-left:auto;font:500 .82rem/1.5 system-ui}
.crop-check details{border-top:1px solid #c6d6c8}
.crop-check summary{padding:.9rem 0;cursor:pointer;list-style:none}
.crop-check summary::-webkit-details-marker{display:none}
.crop-check summary:after{content:'＋';font-size:1.15rem}
.crop-check details[open]>summary:after{content:'−'}
.crop-check img{border-radius:50%;object-fit:cover}
.crop-check i{display:block;font-family:Georgia,serif}
.crop-proof{padding:0 0 .85rem 1rem;border-left:2px solid #77947e}
.crop-proof a{color:#1a5943;text-decoration:underline;text-underline-offset:3px}
.crop-proof details{margin-top:.8rem;font-size:.8rem}
@media(max-width:620px){.crop-check header small,.crop-check strong{margin:0;flex-basis:85%}.crop-check summary{gap:.5rem}.crop-check summary span{flex:1}}
</style>
