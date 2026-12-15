<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAccount } from '../stores/account'
import { useBackendStore } from '../stores/backend'
import { passwordIssue, safeReturnPath } from '../account/rules'
import TurnstileChallenge from '../components/TurnstileChallenge.vue'
import UiIcon from '../components/UiIcon.vue'
import { AccountError } from '../account/api'

const route = useRoute(), router = useRouter(), account = useAccount(), backend = useBackendStore()
const registering = computed(() => route.name === 'register')
const returnTo = computed(() => safeReturnPath(route.query.redirect))
const security = computed(() => backend.security)
const connecting = computed(() => backend.state === 'checking' || backend.state === 'warming')
const form = reactive({ email: '', name: '', password: '', confirm: '' })
const showPassword = ref(false), error = ref(''), touched = ref(false)
const challengeShown = ref(false), loginChallenge = ref(false)
const checkingSession = ref(false), notice = ref(''), created = ref(false)
const locked = computed(() => account.busy || checkingSession.value || challengeShown.value)
const passwordHint = computed(() => registering.value && touched.value ? passwordIssue(form.password) : '')
const switchTo = computed(() => ({
  path: registering.value ? '/login' : '/register',
  query: returnTo.value !== '/account' ? { redirect: returnTo.value } : {},
}))
const submitLabel = computed(() => {
  if (challengeShown.value) return '等待验证…'
  if (checkingSession.value) return '正在确认登录状态…'
  if (account.busy) return registering.value ? '正在注册…' : '正在登录…'
  if (connecting.value) return '等待服务连接…'
  return registering.value ? '注册并登录' : '登录'
})
let alive = true

async function loadSecurity() {
  await backend.check()
}

function challengeFailed() {
  challengeShown.value = false
  error.value = '验证已超时或暂不可用。请重新点击下方按钮继续。'
}

function verified(token:string) {
  if (!alive || !challengeShown.value) return
  challengeShown.value = false
  void submit(token)
}

async function submit(token?:string) {
  if (locked.value || !security.value || created.value) return
  const origin = route.fullPath
  const wasRegistering = registering.value
  const destination = returnTo.value
  notice.value = ''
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
    if (form.name.trim().length < 2) {
      error.value = '昵称至少需要两个非空字符。'
      return
    }
  }
  if (!token && security.value.turnstileEnabled && (wasRegistering || loginChallenge.value)) {
    challengeShown.value = true
    return
  }

  try {
    if (wasRegistering) await account.register(form.email, form.name, form.password, token)
    else await account.login(form.email, form.password, token)
  } catch (cause) {
    if (!alive || route.fullPath !== origin) return
    const failure = cause instanceof AccountError ? cause : null
    if (failure?.code === 'CHALLENGE_REQUIRED' && !token) {
      if (!security.value?.turnstileEnabled) await loadSecurity()
      if (!alive || route.fullPath !== origin) return
      if (security.value?.turnstileEnabled) {
        loginChallenge.value = !wasRegistering
        challengeShown.value = true
        return
      }
    }
    if (wasRegistering && (!failure || !failure.status || failure.status >= 500)
        && !failure?.code?.startsWith('CHALLENGE_')) {
      error.value = '未收到明确的注册结果。请先尝试登录，避免重复注册。'
    } else {
      error.value = failure?.message || '暂时无法连接账户服务，请重试。'
    }
    return
  }
  if (!alive || route.fullPath !== origin) return
  form.password = ''
  form.confirm = ''
  loginChallenge.value = false
  created.value = wasRegistering
  checkingSession.value = true
  notice.value = wasRegistering ? '注册成功，正在确认登录状态…' : '正在确认登录状态…'
  const expectedId = account.profile?.id
  await account.refresh()
  if (!alive || route.fullPath !== origin) return
  checkingSession.value = false
  if (account.error || !account.profile || account.profile.id !== expectedId) {
    if (wasRegistering) await router.replace(switchTo.value)
    notice.value = wasRegistering ? '注册成功。自动登录未能确认，请使用刚才的邮箱和密码登录。'
      : '未能确认登录状态，请检查浏览器是否允许本站 Cookie，再重新登录。'
    return
  }
  if (wasRegistering) {
    notice.value = '注册成功，已自动登录。'
    return
  }
  await router.replace(destination)
}

watch(() => form.email, () => { loginChallenge.value = false })

watch(() => route.fullPath, () => {
  challengeShown.value = loginChallenge.value = checkingSession.value = created.value = false
  form.password = ''
  form.confirm = ''
  error.value = notice.value = ''
  touched.value = false
  showPassword.value = false
})

onMounted(async () => {
  void loadSecurity()
  const origin = route.fullPath
  await account.refresh()
  if (!alive || origin !== route.fullPath || !account.profile || account.busy || checkingSession.value || created.value) return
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
      <h1 id="account-title">{{ created ? '账户已创建' : registering ? '创建账户' : '登录' }}</h1>
      <p v-if="notice" role="status" class="auth-entry-note">{{ notice }}</p>
      <template v-if="created">
        <p class="auth-entry-note">{{ form.email }}</p>
        <RouterLink v-if="!checkingSession" class="auth-entry-submit auth-continue" :to="returnTo" replace>
          {{ returnTo === '/account' ? '进入我的账户' : '继续访问原页面' }}
        </RouterLink>
      </template>
      <template v-else>
      <p v-if="!registering && route.query.redirect" class="auth-entry-note">登录后将返回刚才的页面。</p>
      <p v-if="connecting" class="auth-entry-note" role="status">
        {{ backend.state === 'warming' ? '云端服务正在启动，连接后可继续。' : '正在连接账户服务…' }}
      </p>
      <div v-else-if="!security" class="auth-entry-message" role="alert">
        <p>{{ backend.state === 'unconfigured' ? '当前站点尚未连接账户服务。' : '账户服务暂未响应，已保留你的输入。' }}</p>
        <button class="auth-entry-link" type="button" @click="loadSecurity">重新连接</button>
      </div>
      <p v-if="error" class="auth-entry-message" role="alert">{{ error }}</p>
      <form @submit.prevent="submit()">
        <label v-if="registering">昵称
          <input v-model="form.name" autocomplete="nickname" required minlength="2" maxlength="60" :disabled="locked">
        </label>
        <label>邮箱
          <input v-model="form.email" type="email" autocomplete="username" required maxlength="254" :disabled="locked">
        </label>
        <div>
          <label for="account-password">密码</label>
          <div class="auth-entry-password">
            <input id="account-password" v-model="form.password" :type="showPassword ? 'text' : 'password'"
              :autocomplete="registering ? 'new-password' : 'current-password'" required maxlength="200"
              :aria-describedby="registering ? 'password-hint' : undefined" :disabled="locked" @blur="touched = true">
            <button class="auth-entry-link" type="button" :aria-pressed="showPassword"
              @click="showPassword = !showPassword">{{ showPassword ? '隐藏密码' : '显示密码' }}</button>
          </div>
          <p v-if="registering" id="password-hint" class="auth-entry-note">{{ passwordHint || '请使用 12–72 个 UTF-8 字节的密码。' }}</p>
        </div>
        <label v-if="registering">确认密码
          <input v-model="form.confirm" :type="showPassword ? 'text' : 'password'" autocomplete="new-password"
            required maxlength="200" :disabled="locked">
        </label>
        <div v-if="security?.turnstileEnabled && security.turnstileMode !== 'disabled'"
          class="auth-protection" role="status">
          <UiIcon name="shield" :size="21"/>
          <div>
            <strong>Cloudflare Turnstile</strong>
            <span>{{ security.turnstileMode === 'test' ? '测试模式' : '人机验证已启用' }}</span>
            <p v-if="!challengeShown">{{ registering ? '提交注册信息后验证，通过后自动继续。' : '仅在登录存在风险时要求验证。' }}</p>
          </div>
        </div>
        <TurnstileChallenge v-if="challengeShown && security?.turnstileEnabled" :site-key="security.siteKey"
          :action="registering ? 'register' : 'login'"
          @token="verified" @error="challengeFailed"/>
        <button class="auth-entry-submit" :disabled="locked || !security">{{ submitLabel }}</button>
      </form>
      <button v-if="challengeShown" class="auth-entry-link" type="button" @click="challengeShown = false">取消验证并修改信息</button>
      <p v-if="!account.busy && !checkingSession" class="auth-entry-switch">
        {{ registering ? '已有账户？' : '还没有账户？' }}
        <RouterLink :to="switchTo">{{ registering ? '登录' : '注册' }}</RouterLink>
      </p>
      <p v-if="registering" class="auth-entry-note">请使用你能管理的邮箱。当前未提供邮件找回密码。</p>
      </template>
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
.auth-protection { display: flex; align-items: flex-start; gap: .55rem; padding: .7rem .8rem; background: #e9eee2; color: #28482e; font: 400 .875rem/1.55 system-ui, sans-serif; }
.auth-protection svg { flex: none; }
.auth-protection strong { margin-right: .55rem; font-weight: 650; }
.auth-protection span { display: inline-block; font-size: .8rem; }
.auth-protection p { margin: .15rem 0 0; color: #425740; }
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
.auth-continue { display:grid; place-items:center; margin-top:1.5rem; text-decoration:none; }
.auth-entry-submit:disabled { background: #e1e3d7; color: #475044; cursor: default; }
.auth-entry-note, .auth-entry-message, .auth-entry-switch { margin: .65rem 0 0; font-size: .92rem; line-height: 1.6; }
.auth-entry-message { border-left: 2px solid #965e3b; padding-left: .65rem; }
.auth-entry-message p { margin: 0; }
.auth-entry-switch { margin-top: 1.15rem; }
.auth-entry-switch a { color: inherit; text-decoration: underline; text-underline-offset: .2em; }
</style>
