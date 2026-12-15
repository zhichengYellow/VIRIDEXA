// Local preview only. Synthetic API responses, no provider calls or real account.
const {chromium}=require(process.env.VX_PLAYWRIGHT||'playwright')
const assert=require('node:assert/strict')
const base=process.env.VX_ORIGIN||'http://127.0.0.1:4173'
assert.equal(new URL(base).hostname,'127.0.0.1')
const sample='sample:'+'a'.repeat(64)
const points=['b','c'].map((key,i)=>({id:'candidate:'+key.repeat(64),sampleId:sample,kind:'OIL_CONTENT',unit:'%',basis:i?'dry':'fresh',value:i?12:0,publicationState:'SOURCE_PUBLIC',knowledgeConfidence:'SOURCE_REPORTED'}))
const node={id:'plant:2',displayLabel:'Ginkgo biloba',nodeType:'PLANT'}
const security={turnstileEnabled:false,turnstileMode:'disabled',siteKey:'',registrationChallengeRequired:false,loginChallengeMode:'progressive',proxyTrustConfigured:false}
async function run(browser,width){
 const page=await browser.newPage({viewport:{width,height:844}})
 page.setDefaultTimeout(9000)
 const errors=[]
 let payload,details=0,neighbors=0
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname.replace('/api/v1/','')
  const send=json=>r.fulfill({status:200,json})
  if(path==='security/meta')return send(security)
  if(path==='account/session')return send({id:1,email:'test@example.invalid',displayName:'本地测试',roles:['MEMBER']})
  if(path==='csrf')return send({headerName:'X-CSRF-TOKEN',token:'isolated'})
  if(path==='graph/meta')return send({nodeCounts:{PLANT:1},nodeTypes:['PLANT'],relationTypes:[]})
  if(path.startsWith('graph/nodes/')){
   if(!path.endsWith('neighbors')){details++;return send(node)}
   neighbors++
   if(neighbors===1)return r.fulfill({status:503,json:{}})
   return send({nodes:[node],edges:[],centerId:node.id,hasMore:false})
  }
  if(path==='workbench/overview')return r.fulfill({status:503,json:{}})
  if(path==='workbench/plants')return send([])
  if(path==='workbench/samples')return send({items:[{id:sample,label:'隔离样本',measurementCount:2,linkageState:'UNLINKED',sources:[]}],hasMore:false})
  if(path==='workbench/points')return send({items:points,hasMore:false})
  if(path.endsWith('/evidence'))return send({point:points[0],sources:[],lineage:[]})
  if(path==='agent/meta')return send({modelConfigured:false})
  if(path==='agent/runs'){payload=r.request().postDataJSON();return send({id:'test',status:'DEGRADED',mode:'SEARCH_FALLBACK',trace:[],usage:{modelCalls:0,toolCalls:0},answer:{claims:[],limitations:[],summary:'隔离测试'}})}
  return r.fulfill({status:404,json:{}})
 })
 await page.goto(base+'/knowledge-graph?nodeId=plant:2')
 await page.locator('.kg-error button').click()
 await page.waitForFunction(()=>!document.querySelector('.kg-message,.kg-error'))
 assert.equal(details,1);assert.equal(neighbors,2)
 await page.goto(base+'/workbench')
 await page.getByRole('button',{name:/含油率并列/}).click()
 await page.locator('.wb-chart canvas').first().waitFor()
 assert.ok(await page.locator('.wb-list input').isChecked())
 assert.equal(new URL(page.url()).searchParams.get('kind'),'OIL_CONTENT')
 await page.getByRole('button',{name:'数据列表'}).click()
 const inputs=page.locator('.wb-data-panel input[type=checkbox]')
 await inputs.nth(0).check();await inputs.nth(1).check()
 await page.locator('.wb-ask').click()
 const text=await page.locator('#botanical-question').inputValue()
 assert.match(text,/计量基础/)
 assert.equal(payload,undefined)
 await page.locator('.agent-input-dock button[type=submit]').click()
 await page.getByText('隔离测试',{exact:true}).waitFor()
 assert.equal(payload.experience,'RESEARCH')
 assert.deepEqual(payload.context,{kind:'OIL_CONTENT',sampleIds:[sample],pointIds:points.map(p=>p.id)})
 await page.getByRole('link',{name:'打开工作台'}).click()
 await page.locator('.wb-ask').filter({hasText:'2 条'}).waitFor()
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[])
 console.log('PASS',width,'graph retry, independent samples, two measurements, assistant and return')
 await page.close()
}
;(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN})
 try{for(const width of [375,1440])await run(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
