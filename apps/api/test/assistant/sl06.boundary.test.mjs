import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {demoMock,actionProposal} from '../../dist/evaluation/ai-demo.js'
const {fixtures,pins}=JSON.parse(readFileSync(new URL('../../evaluation/sl06.action-fixture.json',import.meta.url)))
const id='POC01'
const input={version:'plan-context-v3',scope:'N',text:fixtures[Number(id.slice(-1))-1].text,aliases:[],criteria:{arrival:'2026-12-28',departure:'2026-12-30',guests:2,total:2000000,preferences:[]}}
const action={action:'PROPOSE_CHANGE',guests:0,amountVnd:1500000,unit:'NIGHT',preference:'DESK',rooms:[],guestText:'',amountText:'một triệu rưỡi',unitText:'mỗi đêm',preferenceText:'bàn làm việc',refText:''}
const raw=JSON.stringify(action)
const sentinel='private-synthetic-marker'
const pad=n=>raw+' '.repeat(n-Buffer.byteLength(raw))
const cases=[
 ...[767,768,769,2048,8192,8193].map(n=>[String(n),n>8192?'CONTENT_BYTE_LIMIT':'OK',{content:pad(n)}]),
 ['token-over','OVER',{tokens:769}],['model','MODEL_MISMATCH',{model:sentinel}],
 ['choices','CHOICE_COUNT',{count:2}],['finish','FINISH_REASON',{finish:sentinel}],
 ['role','MESSAGE_ROLE',{message:{role:sentinel}}],['tool','UNEXPECTED_TOOL_CALL',{message:{tool_calls:[sentinel]}}],
 ['function','UNEXPECTED_FUNCTION_CALL',{message:{function_call:{name:sentinel}}}],
 ['refusal','REFUSAL',{message:{refusal:sentinel}}],['type','CONTENT_TYPE',{content:{}}],
 ['parse','JSON_PARSE',{content:'{'+sentinel}],['duplicate','DUPLICATE_KEY',{content:'{"\\u0061ction":"REFUSE",'+raw.slice(1)}],
 ['unknown','UNKNOWN_KEY',{patch:{[sentinel]:1}}],['missing','MISSING_KEY',{patch:{amountText:undefined}}],
 ['invalid action','WIRE_SCHEMA_INVALID',{patch:{action:sentinel}}],
 ['domain','WIRE_SCHEMA_INVALID',{patch:{unit:'WEEK'}}],['guests','GUESTS_RANGE',{patch:{guests:21}}],
 ['amount','AMOUNT_RANGE',{patch:{amountVnd:2147483648}}],['rooms','ROOM_COUNT',{patch:{rooms:['r1','r2','r3']}}],
 ['length','EVIDENCE_LENGTH',{patch:{amountText:sentinel.repeat(6)}}],
 ['control','EVIDENCE_CONTROL_CHARACTER',{patch:{refText:sentinel+'\n'}}]
]
for(const [label,code,c] of cases)test(label+' '+code,async()=>{
 const base=mkdtempSync(join(tmpdir(),'boundary-'))
 mkdirSync(join(base,'live'))
 const p=actionProposal('mock','fake',Date.now()),log=[]
 const content=c.content??JSON.stringify({...action,...c.patch}),tokens=c.tokens??768
 const choice={finish_reason:c.finish??'stop',message:{role:'assistant',content,...c.message}}
 let calls=0
 const s=demoMock(base,p,()=>p,async(_,init)=>{
  calls++
  assert.equal(JSON.parse(init.body).max_completion_tokens,768)
  return new Response(JSON.stringify({model:c.model??p.model,choices:Array(c.count??1).fill(choice),
   usage:{prompt_tokens:589,completion_tokens:tokens,total_tokens:589+tokens,completion_tokens_details:{reasoning_tokens:76}}}),
   {status:200,headers:{'x-ratelimit-remaining-requests':'64','x-ratelimit-remaining-tokens':'7500','x-ratelimit-reset-requests':'10m','x-ratelimit-reset-tokens':'2s'}})
 },e=>log.push(e))
 const b={id:'turn',ownerId:'actor',revision:1,until:Date.now()+10000,guard:async()=>true}
 s.bind(id,b.id,b.ownerId)
 let accepted=false
 try{accepted=(await s.dispatch('planner',input,new AbortController().signal,b))===content}
 catch(e){assert.match(e.message,/DEMO_STOP/)}finally{s.stop()}
 assert.equal(calls,1)
 assert.equal(log.find(x=>x.event==='WIRE').wire,pins.wire[id].sha256)
 const diag=log.find(x=>x.event==='OUTPUT_BOUNDARY')
 const files=readdirSync(join(base,'live','slot-0'))
 assert(files.includes('STOP')&&files.includes('closed'))
 assert.equal(files.filter(x=>x.endsWith('.reserved')).length,1)
 assert.equal(files.some(x=>x.endsWith('.unknown')),!accepted)
 assert.equal(files.some(x=>x.endsWith('.settled')),accepted)
 assert(!JSON.stringify(log).includes(sentinel))
 const stop=log.find(x=>x.event==='STOP').reason
 console.log(JSON.stringify({label,accepted,stop,diag}))
 assert.equal(accepted,code==='OK')
 if(code==='OVER')assert.equal(stop,'OVER')
 else{
  assert.equal(diag?.code,code)
  assert.equal(diag.completionTokens,768)
  if(typeof content==='string')assert.equal(diag.bytes,Buffer.byteLength(content))
 }
})
