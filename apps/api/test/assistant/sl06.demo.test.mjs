import test from 'node:test'
import assert from 'node:assert/strict'
import {pinnedWire} from '../../dist/evaluation/ai-admission.js'
test('diagnostic 400 bounded, classified and redacted',async()=>{
 for(const body of [JSON.stringify({error:{type:'invalid_request_error',code:'json_validate_failed',message:'invalid schema anyOf SECRET123 alice@example.com',failed_generation:'SECRET123'}}),'','malformed','x'.repeat(9000)]){
  let n=0,detail
  const wire=pinnedWire(async()=>{n++;return new Response(body,{status:400})},()=>'fake',()=>{},d=>{detail=d})
  await assert.rejects(wire('https://api.groq.com/openai/v1/chat/completions','{}',new AbortController().signal,()=>{},()=>{}))
  assert.equal(n,1)
  assert.ok(detail)
  assert.doesNotMatch(JSON.stringify(detail),/alice|SECRET|failed_generation/)
  if(body.startsWith('{')){assert.equal(detail.code,'json_validate_failed');assert.equal(detail.message,'invalid schema anyof')}
 }
})

import {demoMock,proposal,demoBody} from '../../dist/evaluation/ai-demo.js'
import {mkdtempSync,mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const input={version:'plan-context-v3',today:'2026-12-24',timezone:'Asia/Ho_Chi_Minh',scope:'N',criteria:{arrival:'2026-12-28',departure:'2026-12-30',guests:2,total:3000000,sort:'RELEVANCE',mandatory:[],preferences:[]},parent:null,recent:['ANSWER'],aliases:[],text:'Còn chốn nào cho mình nghỉ chân?'}
const facts={version:'compose-context-v3',cards:[1600000,1800000,2200000].map((total,i)=>({alias:'r'+(i+1),version:1,total,asOf:'2026-12-24T00:00:00.000Z',source:'CATALOG',verified:i?['wifi','desk']:['wifi']}))}
for(const mode of ['400','429','missing','quota','ok','uid','stop','privacy','stale','cap','timeout','noUsage']){
 test('demo '+mode,async()=>{
 const base=mkdtempSync(join(tmpdir(),'demo-'))
 mkdirSync(join(base,'live'))
 const permit=proposal('snap','test',Date.now())
 const events=[]
 let n=0
 const send=async(url,init)=>{
  n++
  const body=JSON.parse(init.body)
  assert.ok(!init.body.includes('ANSWER'))
  if(mode==='timeout')throw Error('lost')
  if(mode==='400'||mode==='429')return Response.json({error:{code:'json_validate_failed',message:'invalid schema fakeSECRET',failed_generation:'fakeSECRET'}},{status:Number(mode)})
  const planner=body.max_completion_tokens===768
  const content=planner?{version:'intent-v4',intent:'SEARCH',fields:[],secondary:'NONE',uncertain:false}:{version:'compose-v3',cards:facts.cards.map(c=>({alias:c.alias,reason:'TOTAL'}))}
  return Response.json({model:body.model,choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(content)}}],
   usage:mode==='noUsage'?undefined:{prompt_tokens:410,completion_tokens:82,total_tokens:492}},
   {headers:mode==='missing'?{}:{'x-ratelimit-remaining-requests':'90','x-ratelimit-remaining-tokens':mode==='quota'?'200':'7800','x-ratelimit-reset-requests':'13m','x-ratelimit-reset-tokens':'5s'}})
 }
 const {dispatch,stop}=demoMock(base,permit,()=>permit,send,x=>events.push(x))
 const call=(stage,id='a',ownerId='owner')=>dispatch(stage,stage==='planner'?(mode==='privacy'?{...input,text:'example@example.com'}:input):facts,new AbortController().signal,{ownerId,id,revision:1,until:Date.now()+30000,guard:async()=>mode!=='stale'})
 if(mode==='stop')writeFileSync(join(base,'STOP'),'')
 if(['400','429','timeout','noUsage','stop','privacy','stale'].includes(mode))await assert.rejects(call('planner'))
 else if(mode==='cap'){
  for(let i=0;i<5;i++){await call('planner',String(i));await call('final',String(i));dispatch.finish(String(i))}
  await assert.rejects(call('planner','more'))
 }else{
  assert.equal((await call('planner')).secondary,'NONE')
  if(mode==='ok')await call('final')
  else await assert.rejects(call('final','a',mode==='uid'?'other':'owner'))
 }
 stop()
 assert.equal(n,mode==='ok'?2:mode==='cap'?10:['stop','privacy','stale'].includes(mode)?0:1)
 assert.ok(existsSync(join(base,'live','slot-0','closed')))
 assert.throws(()=>demoMock(base,permit,()=>permit,send,()=>{}))
 assert.ok(!JSON.stringify(events).includes('fakeSECRET'))
 if(mode==='400')assert.ok(events.some(e=>e.error?.code==='json_validate_failed'))
 })
}

import {authorize} from '../../dist/modules/assistant/intent/intent.js'
test('demo SDK mock sends typed evidence without history and rejects the old shape',async()=>{
 for(const legacy of [false,true]){
   const base=mkdtempSync(join(tmpdir(),'typed-wire-'))
   mkdirSync(join(base,'live'))
   const permit=proposal('mock','typed',Date.now())
   const text='Hai vợ chồng mình muốn xem phòng'
   let attempts=0
   const send=async(_url,init)=>{
     attempts++
     const body=JSON.parse(init.body)
     assert.equal(body.response_format.json_schema.name,'intent_v4')
     assert.equal(body.response_format.json_schema.strict,true)
     const view=JSON.parse(body.messages[1].content)
     assert.deepEqual(view.readOnly,{today:input.today,timezone:input.timezone,scope:'N',hasDates:true,hasGuests:true,hasBudget:true,aliases:[]})
     assert.doesNotMatch(init.body,/3000000|2026-12-28|2026-12-30/)
     assert.equal(view.text,text);assert.ok(!Object.hasOwn(view,"parent")&&!Object.hasOwn(view,"recent")&&!Object.hasOwn(view,"criteria"))
     const field={key:'GUESTS',raw:'Hai vợ chồng'}
     const content={version:'intent-v4',intent:'SEARCH',secondary:'NONE',uncertain:false,
       fields:[legacy?field:{...field,tag:'SET',value:2}]}
     return Response.json({model:body.model,choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(content)}}],
       usage:{prompt_tokens:500,completion_tokens:120,total_tokens:620}}, {headers:{
         'x-ratelimit-remaining-requests':'50','x-ratelimit-remaining-tokens':'7000',
         'x-ratelimit-reset-requests':'1m','x-ratelimit-reset-tokens':'10s'}})
   }
   const {dispatch,stop}=demoMock(base,permit,()=>permit,send,()=>{})
   try{
     const result=dispatch('planner',{...input,text,parent:{guests:3}},new AbortController().signal,
       {ownerId:'test',id:'mock',revision:1,until:Date.now()+30000,guard:async()=>true})
     if(legacy)await assert.rejects(result)
     else{
       const c={guests:2,checkIn:input.criteria.arrival,checkOut:input.criteria.departure,budgetTotalVnd:input.criteria.total}
       const decision=authorize(await result,text,c,undefined,[],input.today,true)
       assert.equal(decision.policy.tool,'search_rooms')
       assert.equal(decision.slots,undefined)
     }
     assert.equal(attempts,1)
   }finally{stop()}
 }
})
