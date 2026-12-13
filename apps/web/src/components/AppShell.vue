<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAccount } from '../stores/account'
import { useOnboarding } from '../stores/onboarding'
import { botanicalAssets } from '../ui/botanical'
import UiIcon from './UiIcon.vue'
import CommandSearch from './CommandSearch.vue'
import ResearchGuide from './ResearchGuide.vue'

const account = useAccount(), guide = useOnboarding(), route = useRoute(), menu = ref(false)
const auth = computed(() => route.name === 'login' || route.name === 'register')
const workspace = computed(() => ['knowledge-graph', 'workbench', 'assistant', 'review'].includes(String(route.name)))
const navigation = [
  ['/explore', '植物图鉴'], ['/knowledge-graph', '知识图谱'],
  ['/workbench', '科研工作台'], ['/assistant', 'AI 助手'],
]
watch(() => route.fullPath, () => { menu.value = false })
onMounted(() => { void account.refresh() })
</script>

<template>
  <div class="app-shell" :class="{ 'is-workspace': workspace, 'is-account-entry': auth }">
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <header class="app-header app-header-editorial" @keydown.esc="menu = false">
      <RouterLink class="app-brand" to="/" aria-label="VIRIDEXA 植序首页">
        <span>VIRIDEXA <span class="brand-zh">植序</span></span>
      </RouterLink>
      <template v-if="!auth">
        <nav id="app-navigation" class="app-navigation" :class="{ 'is-open': menu }" aria-label="主要导航">
          <RouterLink v-for="[to, label] in navigation" :key="to" :to="to!">{{ label }}</RouterLink>
          <RouterLink v-if="account.isAdmin" to="/review">审核台</RouterLink>
        </nav>
        <div class="app-header-tools">
          <CommandSearch v-if="route.name !== 'home'"/>
          <RouterLink class="app-account" :to="account.profile ? '/account' : { path: '/login', query: { redirect: route.fullPath } }">
            {{ account.profile ? '我的账户' : '登录' }}
          </RouterLink>
          <button class="vx-icon-button mobile-nav-toggle" type="button" :aria-label="menu ? '收起主导航' : '展开主导航'"
            :aria-expanded="menu" aria-controls="app-navigation" @click="menu = !menu">
            <UiIcon :name="menu ? 'close' : 'menu'"/>
          </button>
        </div>
      </template>
      <RouterLink v-else class="app-account auth-return" to="/explore">浏览植物图鉴</RouterLink>
    </header>
    <div id="main-content" class="app-main" tabindex="-1"><slot/></div>
    <ResearchGuide v-if="!auth"/>
    <footer v-if="!auth" class="app-footer" :class="{ 'is-compact': workspace }">
      <RouterLink class="app-brand" to="/">VIRIDEXA 植序</RouterLink>
      <nav aria-label="页脚导航">
        <RouterLink to="/explore">植物图鉴</RouterLink>
        <RouterLink to="/technology">关于项目</RouterLink>
        <button type="button" @click="guide.progress.active ? guide.resume() : guide.begin()">{{ guide.progress.active ? '继续指南' : '使用指南' }}</button>
      </nav>
      <div class="footer-note">
        <details><summary>图片来源与许可</summary>
          <a v-for="asset in botanicalAssets" :key="asset.species" :href="asset.url" target="_blank" rel="noopener noreferrer">
            {{ asset.species }} · {{ asset.credit }} · {{ asset.license }}
          </a>
        </details>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.app-header-editorial { background: #f8f5ed; border-color: #cdc8ba; }
.app-header-editorial .app-brand { font-family: Georgia, 'Songti SC', serif; }
.app-header-editorial .app-navigation a, .app-header-editorial .app-account {
  border-radius: 0;
  font-size: .92rem;
}
.app-header-editorial .auth-return { margin-left: auto; }
@media (max-width: 700px) {
  .app-header-editorial .app-account { padding-inline: .55rem; white-space: nowrap; }
}
</style>
