<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAccount } from '../stores/account'
import { useBackendStore } from '../stores/backend'
import { passwordIssue, safeReturnPath } from '../account/rules'
import TurnstileChallenge from '../components/TurnstileChallenge.vue'
import { AccountError } from '../account/api'

const route = useRoute(), router = useRouter(), account = useAccount(), backend = useBackendStore()
const registering = computed(() => route.name === 'register')
const returnTo = computed(() => safeReturnPath(route.query.redirect))
const security = computed(() => backend.security)
const connecting = computed(() => backend.state === 'checking' || backend.state === 'warming')
const form = reactive({ email: '', name: '', password: '', confirm: '' })
const showPassword = ref(false), error = ref(''), touched = ref(false)
const challengeToken = ref(''), challengeShown = ref(false), challengeReset = ref(0)
const passwordHint = computed(() => registering.value && touched.value ? passwordIssue(form.password) : '')
const switchTo = computed(() => ({
  path: registering.value ? '/login' : '/register',
  query: returnTo.value !== '/account' ? { redirect: returnTo.value } : {},
}))
const submitLabel = computed(() => {
  if (account.busy) return registering.value ? '正在注册…' : '正在登录…'
  if (connecting.value) return '等待服务连接…'
  return registering.value ? '注册并登录' : '登录'
})
let alive = true

async function loadSecurity() {
  await backend.check()
  if (alive && registering.value && security.value?.turnstileEnabled) challengeShown.value = true
}

function clearChallenge() {
  challengeToken.value = ''
  challengeReset.value++
}

async function submit() {
  if (account.busy || !security.value) return
  const origin = route.fullPath
  const wasRegistering = registering.value
  const destination = returnTo.value
  const token = challengeToken.value
  error.value = ''
  touched.value = true

  if (wasRegistering) {
    const problem = passwordIssue(form.password)
    if (problem) {
      error.value = problem
      return
    }
    if (form.password !== form.confirm) {
      error.value = '两次输入的密码不一致。'
      return
    }
    if (security.value.turnstileEnabled && !token) {
      error.value = '请先完成人机验证。'
      return
    }
  }

  try {
    if (wasRegistering) await account.register(form.email, form.name, form.password, token || undefined)
    else await account.login(form.email, form.password, token || undefined)
    if (!alive || route.fullPath !== origin) return
    clearChallenge()
    form.password = ''
    form.confirm = ''
    await router.replace(wasRegistering && destination === '/account'
      ? { path: '/account', query: { welcome: '1' } } : destination)
  } catch (cause) {
    if (!alive || route.fullPath !== origin) return
    const challenge = cause instanceof AccountError && [
      'CHALLENGE_REQUIRED', 'CHALLENGE_INVALID', 'CHALLENGE_EXPIRED', 'CHALLENGE_REPLAY',
    ].includes(cause.code || '')
    error.value = cause instanceof AccountError ? cause.message : '暂时无法连接账户服务，请重试。'
    if (token || challenge) clearChallenge()
    if (challenge) {
      challengeShown.value = true
      if (!security.value?.turnstileEnabled) await loadSecurity()
    }
  }
}

watch(() => route.name, () => {
  clearChallenge()
  challengeShown.value = Boolean(registering.value && security.value?.turnstileEnabled)
  form.password = ''
  form.confirm = ''
  error.value = ''
  touched.value = false
  showPassword.value = false
})

onMounted(async () => {
  void loadSecurity()
  await account.refresh()
  if (!alive || !account.profile) return
  if (!registering.value && returnTo.value.startsWith('/review') && !account.isAdmin) {
    error.value = '当前账户无法访问审核台，请使用有权限的账户登录。'
  } else {
    void router.replace(returnTo.value)
  }
})
onUnmounted(() => {
  alive = false
  form.password = ''
  form.confirm = ''
})
</script>

<template>
  <main class="auth-entry">
    <section aria-labelledby="account-title">
      <h1 id="account-title">{{ registering ? '创建账户' : '登录' }}</h1>
      <p v-if="!registering && route.query.redirect" class="auth-entry-note">登录后将返回刚才的页面。</p>
      <p v-if="connecting" class="auth-entry-note" role="status">
        {{ backend.state === 'warming' ? '云端服务正在启动，连接后可继续。' : '正在连接账户服务…' }}
      </p>
      <div v-else-if="!security" class="auth-entry-message" role="alert">
        <p>{{ backend.state === 'unconfigured' ? '当前站点尚未连接账户服务。' : '账户服务暂未响应，已保留你的输入。' }}</p>
        <button class="auth-entry-link" type="button" @click="loadSecurity">重新连接</button>
      </div>
      <p v-if="error" class="auth-entry-message" role="alert">{{ error }}</p>
      <form @submit.prevent="submit">
        <label v-if="registering">昵称
          <input v-model="form.name" autocomplete="nickname" required minlength="2" maxlength="60" :disabled="account.busy">
        </label>
        <label>邮箱
          <input v-model="form.email" type="email" autocomplete="username" required maxlength="254" :disabled="account.busy">
        </label>
        <div>
          <label for="account-password">密码</label>
          <div class="auth-entry-password">
            <input id="account-password" v-model="form.password" :type="showPassword ? 'text' : 'password'"
              :autocomplete="registering ? 'new-password' : 'current-password'" required maxlength="200"
              :aria-describedby="registering ? 'password-hint' : undefined" :disabled="account.busy" @blur="touched = true">
            <button class="auth-entry-link" type="button" :aria-pressed="showPassword"
              @click="showPassword = !showPassword">{{ showPassword ? '隐藏密码' : '显示密码' }}</button>
          </div>
          <p v-if="registering" id="password-hint" class="auth-entry-note">{{ passwordHint || '请使用 12–72 个 UTF-8 字节的密码。' }}</p>
        </div>
        <label v-if="registering">确认密码
          <input v-model="form.confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password"
            required maxlength="200" :disabled="account.busy">
        </label>
        <TurnstileChallenge v-if="challengeShown && security?.turnstileEnabled" :site-key="security.siteKey"
          :action="registering ? 'register' : 'login'" :reset-key="challengeReset"
          @token="challengeToken = $event" @error="challengeToken = ''"/>
        <button class="auth-entry-submit" :disabled="account.busy || !security">{{ submitLabel }}</button>
      </form>
      <p class="auth-entry-switch">
        {{ registering ? '已有账户？' : '还没有账户？' }}
        <RouterLink :to="switchTo">{{ registering ? '登录' : '注册' }}</RouterLink>
      </p>
      <p v-if="registering" class="auth-entry-note">请使用你能管理的邮箱。当前未提供邮件找回密码。</p>
    </section>
  </main>
</template>

<style scoped>
.auth-entry {
  min-height: calc(100svh - 76px);
  padding: clamp(2rem, 7vh, 5rem) 1.25rem 3rem;
  background: #f8f5ed;
  color: #192c20;
}
.auth-entry section { width: min(100%, 25rem); margin-inline: auto; }
.auth-entry h1 { font: 650 clamp(2.4rem, 6vw, 3.5rem)/1.1 'Songti SC', serif; margin: 0 0 1.25rem; }
.auth-entry form { display: grid; gap: 1rem; margin-top: 1.4rem; }
.auth-entry label { display: block; font-weight: 600; }
.auth-entry input {
  display: block;
  width: 100%;
  min-height: 2.9rem;
  margin-top: .35rem;
  padding: .55rem .7rem;
  background: #fffdf8;
  border: 1px solid #8a9081;
  border-radius: .15rem;
  color: inherit;
  font: inherit;
  box-sizing: border-box;
}
.auth-entry-password { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: .65rem; }
.auth-entry-link { background: none; border: 0; padding: .4rem 0; cursor: pointer; color: inherit; text-decoration: underline; text-underline-offset: .2em; }
.auth-entry-submit { min-height: 3rem; border: 0; background: #35471e; color: #fff; cursor: pointer; font: inherit; font-weight: 650; }
.auth-entry-submit:disabled { background: #e1e3d7; color: #475044; cursor: default; }
.auth-entry-note, .auth-entry-message, .auth-entry-switch { margin: .65rem 0 0; font-size: .92rem; line-height: 1.6; }
.auth-entry-message { border-left: 2px solid #965e3b; padding-left: .65rem; }
.auth-entry-message p { margin: 0; }
.auth-entry-switch { margin-top: 1.15rem; }
.auth-entry-switch a { color: inherit; text-decoration: underline; text-underline-offset: .2em; }
</style>
