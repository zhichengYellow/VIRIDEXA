<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import BackendNotice from './components/BackendNotice.vue'
import AppShell from './components/AppShell.vue'

const route = useRoute()
</script>

<template>
  <AppShell>
    <BackendNotice v-if="route.name !== 'home' && route.name !== 'login' && route.name !== 'register'"/>
    <RouterView/>
  </AppShell>
</template>
