<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PlantSearchInput from '../components/PlantSearchInput.vue'
import BackendNotice from '../components/BackendNotice.vue'
import BotanicalImage from '../components/BotanicalImage.vue'
import UiIcon from '../components/UiIcon.vue'
import { showcaseCrops } from '../ui/botanical'

const router = useRouter()
const query = ref('')
const position = ref(0)
const specimens = [
  showcaseCrops[0]!,
  { id: 2, nameZh: '银杏', species: 'Ginkgo biloba' },
  ...showcaseCrops.slice(1),
]
const current = computed(() => specimens[position.value]!)
const featured = [showcaseCrops[1]!, showcaseCrops[2]!, showcaseCrops[4]!]

function search() {
  const term = query.value.trim()
  void router.push({ path: '/explore', query: term ? { q: term } : {} })
}

function nextSpecimen() {
  position.value = (position.value + 1) % specimens.length
}
</script>

<template>
  <main class="specimen-home">
    <section class="specimen-hero" aria-labelledby="specimen-name">
      <div class="specimen-label">
        <div aria-live="polite" aria-atomic="true">
          <h1 id="specimen-name">{{ current.nameZh }}</h1>
          <p class="specimen-latin" lang="la">{{ current.species }}</p>
        </div>
        <form class="specimen-search" role="search" @submit.prevent="search">
          <UiIcon name="search" :size="21"/>
          <PlantSearchInput v-model="query" label="搜索植物名称" placeholder="搜索中文名或学名"
            @select="router.push(`/plants/${$event.id}`)"/>
          <button type="submit">搜索</button>
        </form>
        <div class="specimen-actions">
          <RouterLink class="specimen-primary" :to="`/plants/${current.id}`">查看详情</RouterLink>
          <button class="specimen-next" type="button" @click="nextSpecimen">下一株 <UiIcon name="arrow" :size="20"/></button>
        </div>
      </div>
      <BotanicalImage :key="current.id" class="specimen-photo" :name="current.species" eager sizes="(max-width: 720px) 100vw, 64vw"/>
    </section>

    <BackendNotice/>

    <section class="specimen-collection" aria-labelledby="collection-title">
      <header>
        <h2 id="collection-title">精选植物</h2>
        <RouterLink class="specimen-next" to="/explore">浏览图鉴 <UiIcon name="arrow" :size="17"/></RouterLink>
      </header>
      <div class="specimen-grid">
        <RouterLink v-for="plant in featured" :key="plant.id" :to="`/plants/${plant.id}`" class="specimen-tile">
          <BotanicalImage :name="plant.species" :caption="false" sizes="(max-width: 540px) 90vw, 31vw"/>
          <h3>{{ plant.nameZh }}</h3>
          <p lang="la">{{ plant.species }}</p>
        </RouterLink>
      </div>
    </section>

    <nav class="specimen-research" aria-label="植物研究入口">
      <RouterLink to="/knowledge-graph">知识图谱 <UiIcon name="arrow" :size="18"/></RouterLink>
      <RouterLink to="/workbench">科研工作台 <UiIcon name="arrow" :size="18"/></RouterLink>
      <RouterLink to="/assistant">AI 助手 <UiIcon name="arrow" :size="18"/></RouterLink>
    </nav>
  </main>
</template>

<style scoped src="../styles/specimen-home.css"></style>
