import test from 'node:test'
import {demoMock,actionProposal} from '../../dist/evaluation/ai-demo.js'
import {ComposerUnavailable} from '../../dist/modules/assistant/action/action-wire.js'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const data=JSON.parse(readFileSync(new URL('../../evaluation/sl06.action-fixture.json',import.meta.url)))
const {fixtures,observed,pins}=data
const blank={...observed[4],action:'SEARCH_CURRENT',guestText:'',amountText:'',unitText:'',preferenceText:'',refText:''}
const search={...blank,...observed[0]},edit={...search,action:'PROPOSE_CHANGE',amountVnd:1500000,unit:'NIGHT',amountText:'một triệu rưỡi',unitText:'mỗi đêm'}
const answers=[search,search,{...edit,...observed[2],preferenceText:'invalid'},{...blank,...observed[3],refText:'hai phòng vừa rồi'},{...blank,...observed[4],refText:'React'}]

const emit=e=>console.log(JSON.stringify(e))
const make=()=>{
 const base=mkdtempSync(join(tmpdir(),'action-'))
 mkdirSync(join(base,'live'))
 const p=actionProposal('snapshot','fake',Date.now())
 return {base,p,dir:join(base,'live','slot-0')}
}
function response(content,status=200,left=7500){
 const payload={model:'openai/gpt-oss-120b',usage:{prompt_tokens:600,completion_tokens:100,total_tokens:700},choices:[{finish_reason:'stop',message:{role:'assistant',content}}]}
 return new Response(JSON.stringify(status===200?payload:{error:{type:'invalid_request_error',code:'invalid_json',message:'private-example'}}),{status,headers:{
  'x-ratelimit-remaining-requests':'64','x-ratelimit-remaining-tokens':String(left),'x-ratelimit-reset-requests':'10m','x-ratelimit-reset-tokens':'2s'}})
}

const input={version:'plan-context-v3',scope:'N',text:fixtures[0].text,aliases:[],criteria:{arrival:'2026-12-28',departure:'2026-12-30',guests:2,total:2000000,preferences:[]}}
for(const mode of ['STOP','cancel','wrongWire','http','timeout','badJSON','duplicate','v4','quota','expiredFacts','wrongPrice','stale','composerJSON','composerHTTP','oversize','empty','revision']){
 test('integrated '+mode+' fail closed',async()=>{
  const {p,base,dir}=make()
  let calls=0
  const log=[]
  const s=demoMock(base,p,()=>p,async(_,init)=>{
   calls++
   if(mode==='timeout')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('TIMEOUT'))))
   if(mode==='http'||mode==='composerHTTP'&&calls===2)return response('',400)
   if(mode==='duplicate')return response('{"action":"REFUSE",'+JSON.stringify(search).slice(1))
   if(mode==='v4')return response(JSON.stringify({intent:'SEARCH',fields:[],version:'intent-v4',uncertain:false}))
   if(mode==='badJSON'||mode==='composerJSON'&&calls===2)return response('{')
   if(mode==='oversize')return response('x'.repeat(769))
   if(mode==='empty')return response('')
   return response(JSON.stringify(search),200,mode==='quota'?1:7500)
  },e=>log.push(e))
  const ctrl=new AbortController()
  const b={id:'test',ownerId:'actor',revision:mode==='revision'?2:1,until:Date.now()+(mode==='timeout'?300:11000),guard:async()=>true}
  s.bind('POC01',b.id,b.ownerId)
  if(mode==='STOP')writeFileSync(join(base,'STOP'),'')
  if(mode==='cancel')ctrl.abort()
  const second=['quota','expiredFacts','wrongPrice','stale','composerJSON','composerHTTP'].includes(mode)
  const planner=()=>s.dispatch('planner',mode==='wrongWire'?{...input,text:'Tìm phòng'}:input,ctrl.signal,b)
  if(second){
   assert.equal(await planner(),JSON.stringify(search))
   const cards=[1600000,1800000].map((total,i)=>({alias:'r'+(i+1),source:'CATALOG',version:1,total,verified:[],asOf:new Date(mode==='expiredFacts'?0:Date.now()).toISOString()}))
   if(mode==='wrongPrice')cards[0].total++
   if(mode==='stale')b.guard=async()=>false
   await assert.rejects(s.dispatch('final',{version:'compose-context-v3',cards},ctrl.signal,b),mode==='composerJSON'?ComposerUnavailable:/DEMO_STOP/)
  }else await assert.rejects(planner(),/DEMO_STOP/)
  const n=['STOP','cancel','wrongWire','revision'].includes(mode)?0:mode.startsWith('composer')?2:1
  assert.equal(calls,n)
  const files=readdirSync(dir)
  assert.equal(files.filter(f=>f.endsWith('.reserved')).length,n)
  assert(files.includes('closed')&&files.includes('STOP'))
  assert(!JSON.stringify(log).includes('private-example'))
  if(mode==='http')assert.equal(log.find(x=>x.error).error.code,'invalid_json')
 })
}
