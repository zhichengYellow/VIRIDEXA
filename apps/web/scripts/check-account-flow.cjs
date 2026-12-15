// Run against a local Vite preview with Playwright. No real accounts or provider calls.
const { chromium } = require(process.env.VX_PLAYWRIGHT || 'playwright')
const assert = require('node:assert/strict')
const base = process.env.VX_ORIGIN || 'http://127.0.0.1:4173'
assert.equal(new URL(base).hostname, '127.0.0.1')
async function main() {
  const browser = await chromium.launch({ executablePath:process.env.CHROME_BIN })
  try {
    const page = await browser.newPage({viewport:{ width:375,height:812 }})
    page.setDefaultTimeout(6000)
    const profile = { id:7, email:'reader@example.invalid', displayName:'测试访客', roles:['MEMBER'] }
    let scenario, session, posts, widgets
    await page.route('https://challenges.cloudflare.com/**', r => {
      if (scenario === 'offline') return r.abort()
      return r.fulfill({ contentType:'application/javascript', body:`
        window.turnstile={render(el,opts){
          const button=document.createElement('button')
          button.type='button'
          button.textContent='Complete '+opts.action
          button.onclick=()=>opts.callback('fixture-'+opts.action)
          el.append(button)
          return 'widget'
        },remove(){}}
      ` })
    })
    await page.route('**/api/**', r => {
      const req = r.request(), endpoint = new URL(req.url()).pathname.split('/').pop()
      const send = (status,json) => r.fulfill({status,json})
      if (endpoint === 'meta') {
        const enabled = scenario !== 'disabled'
        return send(200,{turnstileEnabled:enabled,turnstileMode:enabled ? (scenario==='normal'?'production':'test') : 'disabled',siteKey:enabled?'fixture':'',
          registrationChallengeRequired:enabled,loginChallengeMode:'progressive',proxyTrustConfigured:false})
      }
      if (endpoint === 'session') return session ? send(200,profile) : send(401,{})
      if (endpoint === 'csrf') return send(200,{headerName:'X-CSRF-TOKEN',token:'isolated'})
      if (['login','register'].includes(endpoint)) {
        assert.equal(req.headers()['x-csrf-token'],'isolated')
        const token = req.postDataJSON().turnstileToken
        posts.push(endpoint)
        if (endpoint === 'register') assert.equal(token,'fixture-register')
        if (scenario === 'risk' && !token) return send(403,{code:'CHALLENGE_REQUIRED'})
        if (scenario === 'risk') assert.equal(token,'fixture-login')
        if (scenario === 'empty') return r.fulfill({status:204})
        if (scenario === 'lost') return send(504,{})
        if (scenario === 'duplicate') return send(409,{})
        session = scenario !== 'no-cookie' || endpoint === 'login'
        return send(endpoint === 'register'?201:200,profile)
      }
      return send(200,{})
    })
    const submit = page.locator('.auth-entry-submit')
    const protection = page.locator('.auth-protection')
    scenario = 'disabled'
    await page.goto(base+'/login')
    await page.locator('.auth-entry-submit:enabled').waitFor()
    assert.equal(await protection.count(),0)
    console.log('PASS disabled')
    for (scenario of ['offline','ok','no-cookie','lost','empty','duplicate','normal','risk']) {
      session = false
      posts = []
      const login = ['normal','risk'].includes(scenario)
      await page.setViewportSize({width:scenario==='normal'||scenario==='duplicate'?1440:375,height:812})
      await page.goto(base+(login?'/login':'/register')+'?redirect=/account')
      await protection.waitFor()
      const copy = await protection.innerText()
      assert.match(copy,/Cloudflare Turnstile/)
      assert.match(copy,scenario==='normal'?/人机验证已启用/:/测试模式/)
      assert.match(copy,login?/登录存在风险/:/提交注册信息后验证/)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if (!login) await page.getByLabel('昵称').fill(profile.displayName)
      await page.getByLabel('邮箱').fill(profile.email)
      const password = crypto.randomUUID()
      await page.getByLabel('密码',{exact:true}).fill(password)
      if (!login) await page.getByLabel('确认密码').fill(password)
      widgets = page.locator('.turnstile-host')
      assert.equal(await widgets.count(),0)
      await submit.click()
      if (scenario === 'offline') {
        await page.getByText(/验证已超时或暂不可用/).waitFor()
        assert.ok(await submit.isEnabled())
        assert.ok(await protection.isVisible())
        assert.deepEqual(posts,[])
        console.log('PASS offline')
        continue
      }
      if (!login || scenario === 'risk') {
        const challenge = page.getByText(login?'Complete login':'Complete register')
        await challenge.waitFor()
        assert.ok(await protection.isVisible())
        assert.equal(await protection.locator('p').count(),0)
        if (scenario === 'ok') await page.waitForTimeout(15500)
        await challenge.click()
      }
      if (scenario === 'ok') {
        await page.getByText('注册成功，已自动登录。').waitFor()
        await page.getByText('进入我的账户').click()
      } else if (scenario === 'no-cookie') {
        await page.waitForURL('**/login')
        await page.getByText(/注册成功。自动登录未能确认/).waitFor()
        assert.equal(await page.getByLabel('邮箱').inputValue(),profile.email)
        await page.getByLabel('密码',{exact:true}).fill(password)
        await submit.click()
      }
      if (['lost','empty','duplicate'].includes(scenario)) {
        await page.getByText(scenario==='duplicate'?/该邮箱可能已注册/:/未收到明确/).waitFor()
        assert.equal(await widgets.count(),0)
        await page.getByRole('link',{name:'登录',exact:true}).click()
        await page.waitForURL('**/login')
      } else {
        await page.waitForURL(url=>url.pathname==='/account')
        await page.getByText(profile.email,{exact:true}).waitFor()
      }
      assert.deepEqual(posts,login ? (scenario==='risk'?['login','login']:['login']) :
        (scenario==='no-cookie'?['register','login']:['register']))
      console.log('PASS',scenario)
    }
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})
