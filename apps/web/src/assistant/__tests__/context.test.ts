import {test} from 'node:test';import assert from 'node:assert/strict';import {parseAgentContext,assistantApi} from '../api.ts';
test('parses only bounded structured workbench context',()=>{assert.deepEqual(parseAgentContext(JSON.stringify({plantId:2,sampleIds:['sample:1'],sourceId:'12',kind:'oil'})),{context:{plantId:2,sampleIds:['sample:1'],sourceId:'12',kind:'oil'},error:''});assert.match(parseAgentContext('x'.repeat(2049)).error,/2 KB/);assert.match(parseAgentContext(JSON.stringify({sampleIds:[],scope:'admin'})).error,/权限或审核字段/);assert.match(parseAgentContext(JSON.stringify({sampleIds:['a','b','c','d','e']})).error,/格式无效/)});
test('Agent run submits the provided context with the question',async()=>{const original=globalThis.fetch;const calls:{url:string;init?:RequestInit}[]=[];globalThis.fetch=async(input,init)=>{const url=String(input);calls.push({url,init});return new Response(JSON.stringify(url.endsWith('/csrf')?{token:'t',headerName:'X-CSRF-TOKEN'}:{id:'r',status:'QUEUED'}),{status:200,headers:{'Content-Type':'application/json'}})};try{await assistantApi.start('question',undefined,{sampleIds:['sample:7'],plantId:3});const posted=calls.at(-1)!;assert.equal(posted.url,'/api/v1/agent/runs');assert.deepEqual(JSON.parse(String(posted.init?.body)),{question:'question',context:{sampleIds:['sample:7'],plantId:3}});assert.equal((posted.init?.headers as Record<string,string>)['X-CSRF-TOKEN'],'t')}finally{globalThis.fetch=original}});
test('workbench carries exact public measurements only within the four-record limit',()=>{
 const sampleIds=['sample:'+'a'.repeat(64)]
 const pointIds=['candidate:'+'b'.repeat(64),'candidate:'+'c'.repeat(64)]
 assert.deepEqual(parseAgentContext(JSON.stringify({sampleIds,pointIds})).context,{sampleIds,pointIds})
 for(const bad of [['course-measurement:1'],[...pointIds,...pointIds],Array.from('abcde',x=>'candidate:'+x.repeat(64))]){
  assert.equal(parseAgentContext(JSON.stringify({sampleIds,pointIds:bad})).context,null)
 }
})
