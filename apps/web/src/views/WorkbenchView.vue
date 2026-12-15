<script setup lang="ts">
import '../styles/workspaces.css'
import {computed,onMounted,onUnmounted,ref,watch,shallowRef} from 'vue'
import { useAccount } from '../stores/account'
import {useRoute,useRouter} from 'vue-router'
import type * as echarts from 'echarts/core'
import {workbenchApi,type Overview,type Plant,type Sample,type Point,type Evidence,type Comparison} from '../workbench/api'
import {NOTICE,toggleSelection,groups,chartRows,distributionGroups,distributionRows,sampleQuery} from '../workbench/state'
const route=useRoute(),router=useRouter(),account=useAccount()
const admin=ref(false),overview=ref<Overview|null>(null),plants=ref<Plant[]>([]),samples=ref<Sample[]>([]),points=ref<Point[]>([]),selected=ref<string[]>([]),evidence=ref<Evidence|null>(null),comparison=ref<Comparison|null>(null)
const q=ref(String(route.query.q??'')),kind=ref(String(route.query.kind??'')),part=ref(String(route.query.plantPart??'')),status=ref(String(route.query.status??'')),source=ref(String(route.query.sourceId??'')),unlinked=ref(route.query.unlinked==='true'),error=ref(''),busy=ref(false),chart=ref<HTMLElement|null>(null),chartObj=shallowRef<echarts.ECharts|null>(null)
const displayMode=ref<'parallel'|'composition'|'table'>('parallel'),sampleIds=ref(String(route.query.sampleIds??'').split(',').filter(Boolean).slice(0,4)),sampleCursor=ref<string|null>(null),samplesMore=ref(false),pointCursor=ref<string|null>(null),pointsMore=ref(false),pointsCapped=ref(false),chartGroup=ref('')
let controller:AbortController|null=null,evidenceController:AbortController|null=null,compareController:AbortController|null=null,epoch=0,evidenceEpoch=0,compareEpoch=0,resizeObserver:ResizeObserver|null=null
const groupsList=computed(()=>displayMode.value==='composition'?distributionGroups(points.value):groups(points.value)),activePoints=computed(()=>groupsList.value.find(([key])=>key===chartGroup.value)?.[1]??groupsList.value[0]?.[1]??[]),rowsForChart=computed(()=>displayMode.value==='composition'?distributionRows(activePoints.value):chartRows(activePoints.value)),sourceVersionCount=computed(()=>overview.value?.sources.filter(x=>!x.key.startsWith('file:')).length??0)
function confidenceLabel(value:string|null){return ({HUMAN_VERIFIED:'人工核验',SOURCE_REPORTED:'资料中记载',MACHINE_EXTRACTED:'自动提取'} as Record<string,string>)[value??'']??'可信度未知'}
function cancelEvidence(){evidenceController?.abort();evidenceController=null;evidenceEpoch++;evidence.value=null}
function cancelCompare(){compareController?.abort();compareController=null;compareEpoch++;comparison.value=null}
function clearPrivate(){chartObj.value?.clear();busy.value=false;controller?.abort();cancelEvidence();compareController?.abort();compareEpoch++;epoch++;overview.value=null;plants.value=[];samples.value=[];points.value=[];selected.value=[];comparison.value=null;sampleIds.value=[];sampleCursor.value=null;pointCursor.value=null;samplesMore.value=false;pointsMore.value=false;pointsCapped.value=false;error.value=''}
function escapeHtml(value:string){return value.replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]??c))}
let disposed=false
async function renderChart(){if(!chart.value)return;const group=activePoints.value,rows=rowsForChart.value.map(row=>({...row,label:displayMode.value==='composition'?row.label:sampleLabel(row.sampleId).slice(0,14)+' · '+row.label,fullLabel:sampleLabel(row.sampleId)+' · '+(row.analyte??'测量')})),plotted=rows.filter(x=>x.value!==null);if(!plotted.length){chartObj.value?.clear();return}const host=chart.value,renderEpoch=epoch,renderMode=displayMode.value,renderGroup=chartGroup.value;const {echarts:runtime}=await import('../workbench/charts');if(disposed||host!==chart.value||renderEpoch!==epoch||renderMode!==displayMode.value||renderGroup!==chartGroup.value||!chart.value||displayMode.value==='table'||!rowsForChart.value.some(x=>x.value!==null))return;if(!chartObj.value)chartObj.value=runtime.init(chart.value);const unit=group.find(x=>x.unit)?.unit||'单位未提供';chartObj.value.setOption({title:{text:displayMode.value==='composition'?'单样本脂肪酸组分分布':'样本测量记录',subtext:`${plotted.length} 条有数值的记录 · 单位：${unit}`,left:'center',textStyle:{color:'#294132',fontSize:14},subtextStyle:{color:'#637164'}},aria:{enabled:true,description:`描述性记录图：${plotted.length}条数值，单位${unit}；${displayMode.value==='composition'?'同一科学样本内分别显示脂肪酸组分':'按样本与分析物分别显示'}；不同基础分组，不构成科学确认。`},tooltip:{trigger:'axis',formatter:(items:any[])=>items.map(item=>{const row=rows.find(x=>x.id===item.data.id);return `${escapeHtml(row?.fullLabel??row?.analyte??'记录')}<br/>记录ID：${escapeHtml(row?.id??'')}<br/>数值：${item.data.value} ${escapeHtml(unit)}`}).join('<br/><br/>')},grid:{left:55,right:20,top:65,bottom:95},xAxis:{type:'category',data:plotted.map(x=>x.label),axisLabel:{rotate:35,interval:0}},yAxis:{type:'value',name:unit},series:[{type:'bar',data:plotted.map(x=>({value:x.value,id:x.id})),itemStyle:{color:'#52745d'}}]});chartObj.value.off('click');chartObj.value.on('click',(p:any)=>{if(p.data?.id)void openEvidence(String(p.data.id))})}
function deferChart(){requestAnimationFrame(renderChart)}
async function enterAdmin(){try{const r=await fetch('/api/v1/admin/session',{credentials:'include',headers:{Accept:'application/json'}});const session=await r.json();if(!r.ok||!session.roles?.some((x:string)=>['admin','role_admin'].includes(x.toLowerCase())))throw new Error('请先在审核台登录管理员账户，再查看候选范围。');admin.value=true;await router.replace({query:{...route.query,scope:'admin'}})}catch(e){error.value=(e as Error).message}}
function handleFailure(e:unknown){if([401,403].includes((e as {status?:number}).status??0)&&admin.value)leaveAdmin();error.value=(e as Error).message}
function leaveAdmin(){admin.value=false;void router.replace({query:{...route.query,scope:undefined}})}
function query(){return sampleQuery({q:q.value,plantId:route.query.plantId?String(route.query.plantId):undefined,sourceId:source.value,kind:kind.value,plantPart:part.value,status:status.value,unlinked:unlinked.value,limit:'20'})}
const currentPlant=ref<Plant|null>(null),catalogError=ref(''),overviewError=ref('')
const plantId=computed(()=>Number(route.query.plantId)||undefined)
const selectedRows=computed(()=>points.value.filter(p=>selected.value.includes(p.id)))
const selectedGroup=computed(()=>groupsList.value.find(([key])=>key===chartGroup.value)?.[0]??groupsList.value[0]?.[0])
const conclusions={DIRECT:'可直接比较',CONVERTIBLE:'按规则换算后可比',SIDE_BY_SIDE:'仅适合并列查看',INSUFFICIENT:'信息不足，暂不能比较'}
let statsRequest:AbortController|undefined,catalogRequest:AbortController|undefined
let debounce:ReturnType<typeof setTimeout>|undefined
async function getOverview(){
 statsRequest?.abort()
 const request=statsRequest=new AbortController()
 overviewError.value=''
 try{
  const data=await workbenchApi.overview(admin.value,request.signal)
  if(!request.signal.aborted)overview.value=data
 }catch{if(!request.signal.aborted)overviewError.value='统计和来源目录暂不可用，仍可查询样本。'}
}
async function getPlants(){
 catalogRequest?.abort()
 const request=catalogRequest=new AbortController(),id=plantId.value
 catalogError.value=''
 currentPlant.value=null
 plants.value=[]
 try{
  const data=id?[(await workbenchApi.plant(String(id),admin.value,request.signal)).plant]:await workbenchApi.plants(q.value,admin.value,request.signal)
  if(request.signal.aborted)return
  plants.value=data
  currentPlant.value=id?data[0]??null:null
 }catch{if(!request.signal.aborted)catalogError.value='植物资料暂不可用，请重试或清除植物筛选。'}
}
function sampleLabel(id:string){
 const item=samples.value.find(s=>s.id===id)
 return item?.label||item?.sampleKey||id.slice(-8)
}
const taskKinds=[
 {kind:'OIL_CONTENT',label:'含油率并列',count:2},
 {kind:'FAME_COMPOSITION',label:'单样本 FAME 分布',count:1},
 {kind:'OIL_FA_COMPOSITION',label:'油脂脂肪酸组成',count:1},
 {kind:'FOOD_NUTRIENT',label:'食品营养记录',count:1}
]
let preset=''
function startTask(task:typeof taskKinds[number]){
 resetFilters()
 preset=kind.value=task.kind
 displayMode.value=task.kind==='FOOD_NUTRIENT'?'table':task.count===2?'parallel':'composition'
}
function resetFilters(name=''){
 preset=''
 refreshFilters()
 q.value=name;part.value=kind.value=status.value=source.value=''
 unlinked.value=false
 void router.replace({query:{scope:admin.value?'admin':undefined,q:name||undefined}})
}
function independentSearch(){
 const name=currentPlant.value?.scientificName.split(/\s+/).slice(0,2).join(' ')
 resetFilters(name)
}
async function load(){
 controller?.abort();cancelEvidence();cancelCompare()
 const signal=(controller=new AbortController()).signal,n=++epoch
 busy.value=true;error.value='';samples.value=[];points.value=[];chartGroup.value=''
 samplesMore.value=pointsMore.value=pointsCapped.value=false
 void getPlants()
 try{
  const page=await workbenchApi.samples(query(),admin.value,signal)
  if(n!==epoch)return
  samples.value=page.items;sampleCursor.value=page.nextCursor;samplesMore.value=page.hasMore
  if(preset&&preset===kind.value&&!plantId.value&&!admin.value){
   const task=taskKinds.find(t=>t.kind===preset)
   preset=''
   sampleIds.value=page.items.slice(0,task?.count??1).map(s=>s.id)
   persistFilters()
  }
  if(sampleIds.value.length)await loadPoints(false)
 }catch(e){if(!signal.aborted&&n===epoch)handleFailure(e)}
 finally{if(n===epoch)busy.value=false}
}
async function toggleSample(id:string){const next=sampleIds.value.includes(id)?sampleIds.value.filter(x=>x!==id):sampleIds.value.length<4?[...sampleIds.value,id]:sampleIds.value;if(next===sampleIds.value)return;controller?.abort();epoch++;busy.value=false;error.value='';sampleIds.value=next;selected.value=[];persistFilters();chartGroup.value='';points.value=[];pointCursor.value=null;pointsMore.value=false;pointsCapped.value=false;cancelEvidence();cancelCompare();if(!next.length){deferChart();return}await loadPoints(false)}
async function loadPoints(more=true){controller?.abort();cancelEvidence();controller=new AbortController();const signal=controller.signal,n=++epoch,offset=more?pointCursor.value:null;busy.value=true;try{const pp=await workbenchApi.points(sampleIds.value,{kind:kind.value,limit:'60',...(offset?{cursor:offset}:{})},admin.value,signal);if(n!==epoch)return;const merged=more?[...points.value,...pp.items.filter(x=>!points.value.some(old=>old.id===x.id))]:pp.items;points.value=merged.slice(0,120);
if(!more){selected.value=String(route.query.pointIds??'').split(',').filter(id=>points.value.some(p=>p.id===id)).slice(0,4)}
pointCursor.value=pp.nextCursor;pointsMore.value=pp.hasMore&&merged.length<120;pointsCapped.value=merged.length>=120&&pp.hasMore;deferChart()}catch(e){if(!signal.aborted&&n===epoch)handleFailure(e)}finally{if(n===epoch)busy.value=false}}
async function loadMoreSamples(){if(!sampleCursor.value||busy.value)return;controller?.abort();controller=new AbortController();const signal=controller.signal,n=++epoch;busy.value=true;try{const p=await workbenchApi.samples({...query(),cursor:sampleCursor.value},admin.value,signal);if(n!==epoch)return;const seen=new Set(samples.value.map(s=>s.id));samples.value=[...samples.value,...p.items.filter(s=>!seen.has(s.id))];sampleCursor.value=p.nextCursor;samplesMore.value=p.hasMore}catch(e){if(!signal.aborted&&n===epoch)handleFailure(e)}finally{if(n===epoch)busy.value=false}}
function choosePoint(id:string){selected.value=toggleSelection(selected.value,id);cancelCompare();void openEvidence(id)}
async function openEvidence(id:string){cancelEvidence();const n=++evidenceEpoch,scope=admin.value,request=new AbortController();evidenceController=request;try{const result=await workbenchApi.evidence(id,scope,request.signal);if(n===evidenceEpoch&&scope===admin.value)evidence.value=result}catch(e){if(!request.signal.aborted&&n===evidenceEpoch){handleFailure(e);evidence.value=null}}}
async function compare(){if(selected.value.length<2)return;compareController?.abort();const request=new AbortController();compareController=request;const n=++compareEpoch,scope=admin.value;comparison.value=null;try{const result=await workbenchApi.compare(selected.value,scope,request.signal);if(n===compareEpoch&&scope===admin.value)comparison.value=result}catch(e){if(!request.signal.aborted&&n===compareEpoch)handleFailure(e)}}
function assistant(rows:Point[]=selectedRows.value){
 if(admin.value||rows.length>4)return
 const ids=rows.length?[...new Set(rows.map(p=>p.sampleId))]:sampleIds.value
 const c={plantId:ids.length?undefined:plantId.value,sampleIds:ids,
  pointIds:rows.length?rows.map(p=>p.id):undefined,
  sourceId:rows.length?undefined:source.value||undefined,kind:kind.value||undefined,plantPart:part.value||undefined}
 const question=rows.length>1?'这些测量能直接比较吗？请核对单位、计量基础和样本归属。'
  :rows.length?'请核对这条测量的数值、单位和证据来源。'
  :ids.length?'请列出所选独立样本的研究记录和来源。':plantId.value?'请查询当前植物的研究样本和资料来源。':'请核对所选筛选条件下的公开样本。'
 void router.push({path:'/assistant',query:{from:'workbench',question,context:JSON.stringify(c)}})
}
function persistFilters(){
 const filters=query()
 delete filters.limit
 void router.replace({query:{...filters,scope:admin.value?'admin':undefined,sampleIds:sampleIds.value.join(',')||undefined,pointIds:selected.value.join(',')||undefined}})
}
function refreshFilters(){
 if(preset!==kind.value||q.value||source.value||part.value||admin.value)preset=''
 clearTimeout(debounce);controller?.abort();catalogRequest?.abort();epoch++;cancelCompare();cancelEvidence()
 sampleIds.value=[];selected.value=[];points.value=[];samples.value=[];busy.value=true
 debounce=setTimeout(()=>{persistFilters();void load()},320)
}
watch([q,kind,part,status,source,unlinked,plantId],refreshFilters)
watch([sampleIds,selected],()=>{if(!busy.value)persistFilters()})
watch(admin,()=>{clearTimeout(debounce);preset='';void getOverview();void load()})
watch(chart,element=>{resizeObserver?.disconnect();resizeObserver=null;chartObj.value?.dispose();chartObj.value=null;if(element){resizeObserver=new ResizeObserver(()=>chartObj.value?.resize());resizeObserver.observe(element);deferChart()}})
watch([chartGroup,displayMode],()=>{cancelEvidence();deferChart()})
watch(admin,(value,old)=>{if(value!==old)clearPrivate()},{flush:'sync'})
onMounted(async()=>{const initialSamples=[...sampleIds.value];if(route.query.scope==='admin'){try{const r=await fetch('/api/v1/admin/session',{credentials:'include',headers:{Accept:'application/json'}});const s=await r.json();admin.value=r.ok&&s.roles?.some((x:string)=>['admin','role_admin'].includes(x.toLowerCase()))}catch{admin.value=false}if(!admin.value)await router.replace({query:{...route.query,scope:undefined}})}sampleIds.value=initialSamples;if(!admin.value){void getOverview();await load()}})
onUnmounted(()=>{disposed=true;clearTimeout(debounce);statsRequest?.abort();catalogRequest?.abort();controller?.abort();cancelEvidence();compareController?.abort();epoch++;compareEpoch++;resizeObserver?.disconnect();chartObj.value?.dispose()})
</script>
<template>
<main class="wb-page">
<header class="wb-head"><div><h1>科研工作台</h1><p>选样本 → 查看测量 → 核对可比性与来源</p></div>
<button v-if="!admin&&(sampleIds.length||plantId||kind||source)" class="plain-button wb-ask" :disabled="busy||selected.length>4||!(sampleIds.length||plantId||kind||source)" @click="assistant()">{{selected.length?'请 AI 核对所选 '+selected.length+' 条测量':sampleIds.length?'向 AI 询问这 '+sampleIds.length+' 个样本':'带入 AI 助手'}}</button></header>
<p v-if="admin" class="wb-warning">{{NOTICE}} 管理员候选不能传给助手。</p>
<p v-else class="wb-state">来源记录不等于人工核验。独立样本按研究原文展示，名称相似不能证明物种归属。</p>
<div class="wb-mode"><span>{{admin?'管理员候选范围':'公开范围'}}</span><RouterLink v-if="!admin&&account.isAdmin" to="/review">前往审核工作台 →</RouterLink><button v-if="!admin&&account.isAdmin" class="plain-button" @click="enterAdmin">查看管理员候选范围</button><button v-else-if="admin" @click="leaveAdmin">切换公开范围</button><RouterLink :to="{path:'/knowledge-graph',query:{nodeId:plantId?'plant:'+plantId:sampleIds[0],scope:admin?'admin':undefined}}">浏览知识图谱 →</RouterLink></div><p v-if="error" role="alert" class="assistant-error">{{error}} <button class="plain-button" @click="load">重新读取数据</button></p><p v-if="busy" class="wb-state" role="status">正在读取当前范围的数据…</p>
<p v-if="overviewError">{{overviewError}} <button @click="getOverview">重试统计</button></p>
<details v-if="overview" class="wb-overview"><summary>数据覆盖 · {{overview.visibleSamples}} 个样本 / {{overview.unlinkedSamples}} 个未关联 / {{overview.publishedFactCount}} 条正式事实 / {{sourceVersionCount}} 个来源版本</summary><div class="wb-bars"><div v-for="(item,index) in [...overview.states,...overview.kinds,...overview.sources]" :key="`${index}:${item.key}`" class="wb-bar"><span>{{item.label||item.key}}</span><meter min="0" :max="Math.max(1,...[...overview.states,...overview.kinds,...overview.sources].map(x=>x.count))" :value="item.count"></meter><b>{{item.count}}</b></div></div></details>
<section v-if="!admin" class="wb-tasks" aria-label="快速研究">
 <strong>快速研究</strong>
 <button v-for="task in taskKinds" :key="task.kind" :aria-pressed="kind===task.kind" @click="startTask(task)">{{task.label}} ↗</button>
 <small>重置筛选，读取当前列表前 1–2 个样本。仅作浏览，不代表典型值。</small>
</section>
<section class="wb-filters"><label>搜索<input v-model="q" placeholder="植物名、样本原文或研究编号"/></label><label>来源<select v-model="source"><option value="">全部来源</option><option v-for="s in overview?.sources??[]" :key="s.key" :value="s.key">{{s.label}}（{{s.count}}）</option></select></label><label>记录类型<select v-model="kind"><option value="">全部类型</option><option value="OIL_CONTENT">含油率</option><option value="OIL_FA_COMPOSITION">种子油脂肪酸组成</option><option value="FAME_COMPOSITION">FAME脂肪酸组成</option><option value="FOOD_NUTRIENT">食品脂肪酸营养记录</option></select></label><label>植物部位<input v-model="part" placeholder="按记录中的部位筛选"/></label><label v-if="admin">审核状态<select v-model="status"><option value="">全部状态</option><option value="PENDING">待审核</option><option value="HELD">隔离待补充</option><option value="APPROVED">已批准</option><option value="REJECTED">已拒绝</option><option value="NEEDS_EVIDENCE">退回补证</option><option value="REVOKED">已撤回</option><option value="LEGACY_REVIEW_REQUIRED">历史记录待具名复核</option></select></label><label v-if="admin" class="wb-check"><input v-model="unlinked" type="checkbox"/> 仅未关联样本</label></section>
<nav class="wb-actions">
<button class="plain-button" @click="resetFilters()">查看全部样本</button>
<button v-for="id in sampleIds" :key="id" class="plain-button" @click="toggleSample(id)">移除 {{sampleLabel(id)}} ×</button>
<span v-if="selected.length>4">AI 助手每次最多核对 4 条，工作台可比较 12 条。</span>
</nav>
<p v-if="catalogError" role="alert">{{catalogError}} <button @click="getPlants">重试</button></p>
<section v-if="currentPlant" class="wb-focus">
 <h2>{{currentPlant.nameZh||currentPlant.scientificName}} <small>{{currentPlant.scientificName}}</small></h2>
 <RouterLink :to="'/plants/'+currentPlant.id">植物详情</RouterLink> · <RouterLink :to="{path:'/knowledge-graph',query:{nodeId:'plant:'+currentPlant.id}}">关联图谱</RouterLink>
 <p v-if="!busy&&!error&&!samples.length">当前条件下没有直接关联的样本。可解除物种筛选，按学名搜索独立研究中的文字线索。</p>
 <button v-if="!busy&&!error&&!samples.length" class="plain-button" @click="independentSearch">按学名查独立样本 →</button>
</section>
<div class="wb-columns"><aside class="wb-research-rail" aria-label="研究对象与筛选结果">
<details v-if="!plantId&&plants.length" :open="!!q" class="wb-object-panel"><summary>植物目录 · 当前 {{plants.length}} 条</summary>
<ul class="wb-list"><li v-for="p in plants" :key="p.id"><button class="wb-plant" @click="router.replace({query:{plantId:p.id,scope:admin?'admin':undefined}})">{{p.nameZh||p.scientificName}} · 查看关联样本</button><small>{{p.scientificName}}</small></li></ul></details>
<h3>研究样本 · 已选 {{sampleIds.length}} / 4</h3>
<ul class="wb-list"><li v-for="s in samples" :key="s.id"><label><input type="checkbox" :checked="sampleIds.includes(s.id)" :disabled="!sampleIds.includes(s.id)&&sampleIds.length>=4" @change="toggleSample(s.id)"/><b>{{s.label||s.sampleKey}}</b></label><small>{{s.measurementCount}} 条测量 · {{s.linkageState==='UNLINKED'?'未关联物种':s.linkageState}} · {{s.plantPart||'部位未提供'}}</small><small>{{s.sources.map(x=>x.displayLabel).join('、')}} · #{{s.id.slice(-8)}}</small></li></ul>
<p v-if="!samples.length&&!busy&&!error" class="wb-state">没有符合条件的样本。请尝试学名、切换记录类型或查看全部样本。</p>
<button v-if="samplesMore" class="plain-button" :disabled="busy" @click="loadMoreSamples">加载更多样本</button></aside>
<section class="wb-data-panel"><h2>测量记录 <small>{{points.length}} 条</small></h2><nav class="wb-view-modes" aria-label="测量展示模式"><button :aria-pressed="displayMode==='parallel'" @click="displayMode='parallel';chartGroup=''">样本指标并列</button><button :aria-pressed="displayMode==='composition'" @click="displayMode='composition';chartGroup=''">单样本组分分布</button><button :aria-pressed="displayMode==='table'" @click="displayMode='table';chartGroup=''">数据列表</button></nav><p v-if="displayMode==='composition'" class="wb-state">仅显示种子油脂肪酸组分（FAME/OIL_FA）；每组固定一个样本、类型、基础和单位，数值按原记录并列，不归一化到 100，也不纳入食品营养记录。</p><div v-if="displayMode!=='table'&&groupsList.length>1" class="wb-facets"><span>基础、单位或分析物不同，分组显示：</span><button v-for="([key]) in groupsList" :key="key" :aria-pressed="selectedGroup===key" @click="chartGroup=key">{{key}}</button></div><p v-if="sampleIds.length&&!points.length&&!busy&&!error" class="wb-state">所选样本暂无此类型的可用测量记录。脂肪酸与含油率按服务端记录分别查看。</p><p v-if="!sampleIds.length&&!busy&&!error" class="wb-state">勾选样本后，数值会在这里按计量基础和单位分组。<button v-if="samples[0]" class="plain-button" @click="toggleSample(samples[0].id)">查看首个样本 →</button></p><p v-if="points.length&&!activePoints.length" class="wb-state">当前样本没有适用的组分，切换到样本指标并列查看。</p><p v-if="displayMode!=='table'&&activePoints.length&&activePoints.every(x=>x.value==null)" class="wb-state">当前组的数值均未提供，表格仍保留来源记录。</p><div v-if="displayMode!=='table'&&activePoints.some(x=>x.value!==null)" ref="chart" class="wb-chart" role="img" :aria-label="`描述性记录图，单位 ${activePoints.find(x=>x.unit)?.unit||'未提供'}；不同样本独立显示，不代表科学确认`"></div>
<table v-if="activePoints.length&&displayMode!=='table'"><caption>{{displayMode==='composition'?'当前单一样本脂肪酸组分的数据表':'当前测量组的无障碍文本数据表'}}</caption><thead><tr><th>样本 / 分析物</th><th>数值</th><th>单位</th><th>基础</th></tr></thead><tbody><tr v-for="r in rowsForChart" :key="r.id"><td>{{sampleLabel(r.sampleId)}} · {{r.analyte}}</td><td>{{r.value??'未提供数值'}}</td><td>{{activePoints.find(p=>p.id===r.id)?.unit||'—'}}</td><td>{{activePoints.find(p=>p.id===r.id)?.basis||'—'}}</td></tr><tr v-for="p in activePoints.filter(x=>x.value==null&&displayMode!=='composition')" :key="p.id"><td>{{p.sampleId}} · {{p.analyte||p.kind}}</td><td>{{p.rawValue||'未提供数值'}}</td><td>{{p.unit||'—'}}</td><td>{{p.basis||'—'}}</td></tr></tbody></table>
<div v-if="points.length" class="wb-actions">
<button class="plain-button" :disabled="selected.length<2" @click="compare">检查可比性 · {{selected.length}} 条</button>
<button class="plain-button" v-if="!admin&&selected.length&&selected.length<=4" @click="assistant()">让 AI 核对所选测量 ↗</button>
<button class="plain-button" v-if="selected.length" @click="selected=[];cancelCompare()">清除选择</button></div>
<section v-if="comparison" class="wb-comparison" aria-live="polite"><h3>{{conclusions[comparison.conclusion]}}</h3><p>{{comparison.notice}}</p><ul><li v-for="c in comparison.checks" :key="c.dimension"><b>{{c.dimension}} · {{c.status}}</b><br/>{{c.reason}}</li></ul></section><table v-if="points.length"><thead><tr><th>选择</th><th>样本 / 分析物</th><th>数值</th><th>状态</th></tr></thead><tbody><tr v-for="p in (displayMode==='table'?points:activePoints)" :key="p.id"><td><input type="checkbox" :aria-label="`选择 ${p.sampleId} ${p.analyte||p.kind} 进行比较`" :checked="selected.includes(p.id)" @change="choosePoint(p.id)"/><button class="wb-evidence-button" @click="openEvidence(p.id)">查看证据</button></td><td>{{sampleLabel(p.sampleId)}} · {{p.analyte||p.kind}}<small>{{p.basis||"基础未知"}} · #{{p.id.slice(-8)}}</small></td><td>{{p.value??'—'}} {{p.unit||''}}<small>{{p.rawValue??''}}</small></td><td>{{admin?p.reviewState:confidenceLabel(p.knowledgeConfidence)}}</td></tr></tbody></table><button v-if="pointsMore" class="plain-button" @click="loadPoints(true)">加载更多测量</button><p v-if="pointsCapped" class="wb-cap">已达到 120 条测量的工作台上限；可继续缩小筛选范围。</p><button class="plain-button" :disabled="selected.length<2" @click="compare">服务端比较所选 {{selected.length}} 条</button></section>
<aside class="wb-inspector" aria-label="证据与可比性检查器"><h2>证据检查器</h2><template v-if="evidence"><button v-if="!admin" class="plain-button" @click="assistant([evidence.point])">让 AI 核对这条记录 ↗</button><details><summary>测量标识 · {{evidence.point.id.slice(-8)}}</summary>{{evidence.point.id}}</details><dl class="wb-evidence-fields"><dt>研究样本</dt><dd>{{sampleLabel(evidence.point.sampleId)}} · #{{evidence.point.sampleId.slice(-8)}}</dd><dt>原始值</dt><dd>{{evidence.point.rawValue??'未提供'}}</dd><dt>标准化值</dt><dd>{{evidence.point.value??'未提供'}} {{evidence.point.unit||''}}</dd><dt>计量基础</dt><dd>{{evidence.point.basis||'未提供，不能推定'}}</dd><dt>实验方法</dt><dd>{{evidence.point.method||'未记录实验方法'}}</dd><dt>身份 / 部位</dt><dd>{{evidence.point.identityState}} / {{evidence.point.plantPart||'未提供'}}</dd><dt>公开级别 / 可信度</dt><dd>{{evidence.point.publicationState}} / {{confidenceLabel(evidence.point.knowledgeConfidence)}}</dd><dt>来源位置</dt><dd>{{JSON.stringify(evidence.point.locator)}}</dd></dl><p>{{evidence.point.rawValue??'—'}} {{evidence.point.unit||''}} · {{evidence.availability}}</p><ul><li v-for="s in evidence.sources" :key="s.sourceId">来源 {{s.sourceId}} · {{s.displayLabel}} · {{s.licenseState??'许可未知'}}</li></ul><details class="wb-lineage-detail"><summary>展开完整来源链结构</summary><pre>{{JSON.stringify(evidence.lineage,null,2)}}</pre></details><RouterLink v-if="evidence.point.graphNodeId" :to="{path:'/knowledge-graph',query:{nodeId:evidence.point.graphNodeId,scope:admin?'admin':undefined}}">在知识图谱中查看 ↗</RouterLink><a v-if="evidence.reviewUrl&&admin" :href="evidence.reviewUrl">审核记录 ↗</a></template><p v-else>选择一条测量记录查看其来源、定位和数据沿袭。</p><p>比较结果仅说明字段兼容性，不形成科学结论。</p></aside></div></main>
</template>
<style scoped>
.wb-tasks {display:flex;align-items:center;gap:.45rem;flex-wrap:wrap;background:#193e32;color:white;padding:.85rem 1rem;margin:.85rem 0;border-radius:12px}
.wb-tasks strong {font-size:.95rem;margin-right:.55rem}
.wb-tasks button {background:transparent;color:#f3f7f0;border:1px solid #749083;border-radius:6px;padding:.6rem;cursor:pointer;font-size:.85rem}
.wb-tasks button:hover,.wb-tasks button[aria-pressed=true] {background:#e5efd1;color:#173a28}
.wb-tasks small {color:#d0dfd7;font-size:.77rem;flex-basis:100%}
.wb-page .wb-mode {font-size:.86rem;margin:.55rem 0}
.wb-page .wb-filters {grid-template-columns:repeat(4,minmax(0,1fr))}
.wb-page .wb-filters label {min-width:0}
@media(max-width:860px){
 .wb-page .wb-filters,.wb-tasks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .wb-tasks strong,.wb-tasks small{grid-column:1/-1}
 .wb-tasks button{font-size:.78rem;padding:.55rem .2rem}
}

.wb-actions,.wb-focus {display:flex;align-items:center;gap:.65rem;flex-wrap:wrap;margin:1rem 0;overflow-wrap:anywhere}
.wb-focus {padding:1rem;background:#e7f0e6;border-left:3px solid #53785f}
.wb-focus h2,.wb-focus p {margin:0;font-size:1rem}
.wb-focus h2 small {font-weight:400;font-style:italic}
.wb-actions button,.wb-plant {white-space:normal;overflow-wrap:anywhere;max-width:100%}
.wb-plant {border:0;background:none;color:#26523b;text-align:left;padding:4px 0;cursor:pointer}
.wb-page .wb-ask {background:#214d36;color:white;padding:.8rem 1rem}
.wb-page button:disabled {opacity:.55;cursor:not-allowed}
.wb-research-rail ul {max-height:52vh;overflow:auto}
.wb-list label {display:flex;gap:.5rem;align-items:flex-start;cursor:pointer}
.wb-list input {accent-color:#285b40;flex-shrink:0}
.wb-page .wb-overview {margin:12px 0;font-size:.88rem}
@media(max-width:700px){.wb-research-rail ul{max-height:29vh}.wb-page .wb-ask{width:100%}}
</style>
