
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {demoMock,actionProposal} from '../dist/evaluation/ai-demo.js'
import {totals} from './sl06.action-mock.mjs'
const data=JSON.parse(readFileSync(new URL('./sl06.action-fixture.json',import.meta.url)))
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
export function drySession(port,log){
 const {base,p}=make()
 let stopped=false
 const session=demoMock(base,p,()=>p,async(_,init)=>{
  const input=JSON.parse(JSON.parse(init.body).messages[1].content)
  const i=fixtures.findIndex(f=>f.text===input.text)
  return response(i<0?totals(input):JSON.stringify(answers[i]))
 },e=>{if(e.event==='STOP')stopped=true;log(e)})
 port.semantic=session.dispatch
 return {...session,stopped:()=>stopped}
}
