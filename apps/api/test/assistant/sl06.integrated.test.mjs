import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {matrix} from '../../evaluation/sl06.matrix.mjs'
import {demoMock,actionProposal} from '../../dist/evaluation/ai-demo.js'
import {totals} from '../../evaluation/sl06.action-mock.mjs'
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
test('integrated campaign through S15 HTTP, Auth, PostgreSQL and SDK fetch mock',async()=>{
 const {base,p,dir}=make()
 const events=[]
 const log=e=>{events.push(e);emit(e)}
 await matrix(process.env.DATABASE_URL,async port=>{
  const s=demoMock(base,p,()=>p,async(_,init)=>{
   const b=JSON.parse(init.body),input=JSON.parse(b.messages[1].content)
   const i=fixtures.findIndex(f=>f.text===input.text)
   const content=i<0?totals(input):JSON.stringify(answers[i])
   // Exercise the second boundary in FixtureModel after the SDK accepts the response.
   return response(i===2?content+' '.repeat(769-Buffer.byteLength(content)):content)
  },log)
  port.semantic=s.dispatch
  return {...s,stopped:()=>events.some(e=>e.event==='STOP')}
 },log,true)
 assert.deepEqual(events.filter(e=>e.event==='CASE').map(e=>e.result),Array(5).fill('MATCH'))
 assert.equal(events.filter(e=>e.event==='CONFIRMED').length,1)
 assert.equal(events.filter(e=>e.accepted).length,8)
 assert(events.some(e=>e.event==='OUTPUT_BOUNDARY'&&e.bytes===769&&e.code==='OK'&&e.completionTokens===100))
 for(const [id,pin] of Object.entries(pins.wire)){
  assert.equal(events.find(e=>e.event==='WIRE'&&e.case===id&&e.stage==='planner')?.wire,pin.sha256)
 }
 assert.equal(readdirSync(dir).filter(x=>x.endsWith('.settled')).length,8)
 assert.throws(()=>demoMock(base,{...p,id:'again'},()=>({...p,id:'again'}),async()=>{},emit),/REPLAY/)
})
