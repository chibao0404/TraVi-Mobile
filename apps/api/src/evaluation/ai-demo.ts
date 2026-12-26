import Groq from 'groq-sdk'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readdirSync,readFileSync} from 'node:fs'
import {userInfo} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual,parseEnv} from 'node:util'
import {actionContentBytes,decodeAction} from '../modules/assistant/action/action-adapter.js'
import {actionBody,ComposerUnavailable} from '../modules/assistant/action/action-wire.js'
import {composeSchema,intentSchema} from '../modules/assistant/intent/intent-contract.js'
import {compose,privateText} from '../modules/assistant/intent/intent.js'
import {valid} from '../modules/assistant/model/json-schema.js'
import type {FixtureModel} from '../modules/assistant/model/model-gateway.js'
import {checkSynthetic,digest,endpoint,model,observation,once,pinnedWire,structuredRequest} from './ai-admission.js'

const integrated='SL06_ACTION_INTEGRATED_V1'
const sequence=["POC01", "POC04", "POC02", "POC05", "POC03"]
const hashes=[
 "92ff4001098b1af8238216bfc1f387cf7c5b1d3febc2a1715760ff8a8bec667c",
 "0b83a5fa7125c0ba3e7a3cabba83a7a0dd0b8993e675821fd91c00fa6067ac63",
 "297f0480941cd8a10ef2e495ace68c7cf915ac4a4014ee7ca45843607d1b5e2f",
 "df3313ccded0274566b4faa026fec0a1a52cc0bc9299782f48c29fd650c349a0",
 "a57c1276b40b3ac9311a49ffda70a9e4410568f0abfc7fd1c58c691ab8cc1fcc"
]
export function actionProposal(snapshot:string,id:string,start:number){
 return {...proposal(snapshot,id,start,'WORK'),campaign:integrated,cap:8,scope:'ACTION_N_PINNED',pins:digest(hashes)}
}

type Dispatch=NonNullable<FixtureModel['semantic']>
type Stage=Parameters<Dispatch>[0]
type Send=Parameters<typeof pinnedWire>[0]
const root='C:/ProgramData/TraVi/SL06Runtime'
function requireDemo(ok:unknown,code:string):asserts ok{if(!ok)throw Error(code)}
export function proposal(snapshot:string,id:string,start:number,role:'WORK'|'OWNER'='OWNER'){
 return {mode:'LOCAL_ANDROID_DEMO',campaign:'SL06_TYPED_RETEST',role,project:'TraVi-Mobile-Dev',model,endpoint,snapshot,id,start,
  expires:start+1200000,cap:role==='WORK'?7:10,turn:2,tokens:7000,planner:768,final:1024,free:true,zdr:true,paid:0,scope:'S15_FIXTURE_N'}
}
type Permit=ReturnType<typeof proposal>
type Event=(v:Record<string,unknown>)=>void

// Exclude raw history/parent data. Only typed accommodation fields reach the wire.
export function safeInput(stage:Stage,input:any){
 if(stage==='final'){
   requireDemo(input.version==='compose-context-v3','FACTS')
   checkSynthetic(stage,input)
   return input
 }
 requireDemo(input.version==='plan-context-v3'&&input.scope==='N'&&typeof input.text==='string'&&
   !privateText(input.text)&&!/(?:gsk_|sk-|bearer|password|điện thoại|địa chỉ nhà|tên tôi|tên mình|tên anh|cccd|email|liên hệ|thẻ tín dụng|mã đặt|hộ chiếu|zalo|facebook|[0-9]{7,})/iu.test(input.text)&&input.text.length<=500,'PRIVACY')
 const {today,timezone,scope,criteria,aliases,text}=input
 requireDemo(input.binding===undefined||input.binding==='CURRENT'||input.binding==='PREVIOUS','PRIVACY')
 const safe={version:input.version,today,timezone,scope,criteria,parent:null,recent:[],aliases:aliases.slice(0,3),...(input.binding?{binding:input.binding}:{}),text}
 requireDemo(!privateText(JSON.stringify(criteria))&&safe.aliases.every((a:any,i:number)=>a.alias==='r'+(i+1)&&
    typeof a.label==='string'&&!privateText(a.label)&&Object.keys(a).length===2),'PRIVACY')
 return safe
}
export function demoBody(stage:Stage,value:any){
 return structuredRequest(stage,safeInput(stage,value))
}

function session(base:string,p:Permit,read:()=>Permit,send:Send,credential:()=>string,emit:Event){
 const live=join(base,'live')
 const slots=readdirSync(live).filter(n=>/^slot-\d+$/.test(n))
 const times:number[]=[],measured=new Map<number,number>()
 // New grants have independent expiries. The role budget survives rebinding,
 // and all reservations (including lost HTTP responses) count against the day.
 const now=Date.now()
 const action=p.campaign===integrated
 let index=-1,asked=false,finalSent=false
 let ticket:{id:string,owner:string}|undefined
 requireDemo(['WORK','OWNER'].includes(p.role)&&p.id&&p.snapshot&&
   isDeepStrictEqual(p,action?actionProposal(p.snapshot,p.id,p.start):proposal(p.snapshot,p.id,p.start,p.role))&&Number.isSafeInteger(p.start)&&
   now>=p.start&&now<p.expires&&isDeepStrictEqual(p,read())&&!existsSync(join(base,'STOP')),'AUTHORITY')
 let used=0,day=0,tokens=0
 for(const n of slots){
   const dir=join(live,n)
   requireDemo(existsSync(join(dir,'closed'))&&existsSync(join(dir,'STOP')),'BUSY')
   const previous=JSON.parse(readFileSync(join(dir,'grant'),'utf8'))
   requireDemo(previous.id!==p.id&&(!action||previous.campaign!==integrated),'REPLAY')
   for(const name of readdirSync(dir).filter(x=>x.endsWith('.reserved'))){
     const {at,total}=JSON.parse(readFileSync(join(dir,name),'utf8'))
     requireDemo(Number.isSafeInteger(at)&&at>0&&now-at>=60000,'PACE')
     if(previous.campaign===p.campaign&&previous.role===p.role)used++
     if(now-at<86400000){
       requireDemo(Number.isSafeInteger(total)&&total>0&&total<=5120,'ACCOUNTING')
       day++;tokens+=total
     }
   }
 }
 const available=p.cap-used
 requireDemo(available>0&&day+available<=80&&tokens+available*5120<=180000,'CAP')
 const dir=join(live,'slot-'+slots.length),file=(s:string)=>join(dir,s)
 mkdirSync(dir)
 once(file('grant'),p)
 once(file('accounting'),{role:p.role,used,available,day,tokens,roleLimit:p.cap,dayLimit:80})
 let closed=false,owner='',busy=false,turn='',rev=0,estimate=0,plannerDone=false
 let rates:ReturnType<typeof observation>|undefined
 let current:AbortController|undefined
 const check=()=>requireDemo(!closed&&Date.now()<p.expires&&!existsSync(join(base,'STOP'))&&
  !existsSync(file('STOP'))&&isDeepStrictEqual(p,read()),'STOP')
 const stop=(reason='STOP')=>{
  if(closed)return
  closed=true
  current?.abort()
  clearInterval(timer)
  if(!existsSync(file('STOP')))once(file('STOP'),{at:Date.now()})
  if(!busy)close()
  emit({event:'STOP',reason,used:times.length,roleUsed:used+times.length,remaining:available-times.length})
 }
 function close(){if(!existsSync(file('closed')))once(file('closed'),{at:Date.now()})}
 const timer=setInterval(()=>{try{check()}catch{stop()}},250)
 timer.unref()
 const seen=new Set<string>()
 const dispatch:Dispatch=async(stage,input,signal,b)=>{
  requireDemo(!busy&&!closed,'BUSY')
  const planner=stage==='planner'
  if(planner){
   requireDemo(!turn&&!seen.has(b.id),'BUSY')
   turn=b.id;seen.add(turn);rev=b.revision;estimate=0;plannerDone=false
   if(!owner)owner=b.ownerId
  }
  busy=true
  const ctl=new AbortController()
  current=ctl
  const abort=()=>ctl.abort()
  signal.addEventListener('abort',abort,{once:true})
  const deadline=Math.min(Date.now()+15000,b.until,p.expires)
  const limit=setTimeout(abort,Math.max(0,deadline-Date.now()))
  let held='',reason='GUARD',status=0
  try{
   check()
   requireDemo(b.ownerId===owner&&b.id===turn&&rev===b.revision&&(planner||plannerDone),'SCOPE')
   if(action){
    requireDemo(ticket&&ticket.id===b.id&&ticket.owner===b.ownerId&&rev===1,'SCOPE')
    requireDemo(planner?!asked:asked&&!finalSent&&index<3,'STAGE')
    if(planner)asked=true
    else{
     finalSent=true
     checkSynthetic(stage,input)
     requireDemo(input.cards.length===2&&input.cards.every((c:any,i:number)=>
       c.total===[1600000,1800000][i]&&c.version>0&&new Set(c.verified).size===c.verified.length&&
       Date.parse(c.asOf)<=Date.now()&&Date.now()-Date.parse(c.asOf)<30000),'FACTS')
    }
   }
   const body=action&&planner?actionBody(safeInput(stage,input)):demoBody(stage,input),raw=JSON.stringify(body)
   const wireHash=createHash('sha256').update(raw,'utf8').digest('hex')
   const bytes=Buffer.byteLength(raw),cap=bytes+512+body.max_completion_tokens
   const guard=()=>{
    check()
    requireDemo(!ctl.signal.aborted&&!signal.aborted&&Date.now()<deadline,'STOP')
   }
   const sdk=new Groq({apiKey:'guarded',baseURL:new URL(endpoint).origin,maxRetries:0,timeout:15000,logLevel:'off',
    fetch:async(url,init)=>{
     requireDemo(!held&&String(url)===endpoint&&init?.method==='POST'&&init.body===raw&&await b.guard(),'STALE')
     guard()
     const at=Date.now()
     reason='QUOTA'
     const rolling=times.reduce((sum,t,i)=>at-t<60000?sum+(measured.get(i)??8000):sum,0)
     requireDemo(rolling+cap+512<=8000,'QUOTA')
     reason='CAP'
     requireDemo(times.length<available&&estimate+cap<=7000&&bytes+512<=4096,'CAP')
     reason='QUOTA'
     if(rates){
      requireDemo(rates.rpd!==null&&rates.rpd>=1&&rates.rpd<=100&&rates.tpm!==null&&rates.tpm<=8000&&
       rates.rpdResetDuration&&rates.tpmResetDuration&&(at-rates.at>=60000||rates.tpm>=cap+512),'QUOTA')
     }
     reason='WIRE_PIN'
     if(action&&planner)requireDemo(wireHash===hashes[index],'WIRE_PIN')
     reason='ACCOUNTING'
     const path='attempt-'+times.length
     if(action)emit({event:'WIRE',case:sequence[index],stage,bytes,wire:wireHash,cap,estimate:estimate+cap})
     once(file(path+'.reserved'),{at,stage,bytes,total:cap,...(action?{case:sequence[index],wire:wireHash}:{wire:digest(raw),turn:digest(turn),owner:digest(owner)}),revision:rev,paid:0})
     times.push(at);estimate+=cap;held=path
     reason='DELIVERY'
     const wire=pinnedWire(send,credential,guard,d=>{
       const {type,code}=d as any
       const safe=action?{type,code}:d
       once(file(path+'.error'),safe);emit({stage,error:safe})
     })
     return wire(endpoint,raw,ctl.signal,guard,res=>{
      rates=observation(res,at);status=res.status
      once(file(path+'.http'),rates)
      emit({stage,...rates,remaining:available-times.length,estimate})
     })
    }})
   const reply=await sdk.chat.completions.create(body,{signal:ctl.signal})
   guard()
   reason='USAGE'
   const u=reply.usage,r=(u as any)?.completion_tokens_details?.reasoning_tokens
   requireDemo(held&&status===200&&u&&Number.isSafeInteger(u.prompt_tokens)&&u.prompt_tokens>0&&
     Number.isSafeInteger(u.completion_tokens)&&u.completion_tokens>0&&u.total_tokens===u.prompt_tokens+u.completion_tokens&&
     (r==null||Number.isSafeInteger(r)&&r>=0&&r<=u.completion_tokens),'USAGE')
   measured.set(times.length-1,u.total_tokens)
   const usage={prompt:u.prompt_tokens,completion:u.completion_tokens,total:u.total_tokens,reasoning:r}
   once(file(held+'.usage'),usage);emit({stage,usage})
   requireDemo(u.prompt_tokens<=bytes+512&&u.completion_tokens<=body.max_completion_tokens,'OVER')
   reason='OUTPUT'
   const typed=action&&planner
   const choice=reply.choices?.[0],msg=choice?.message
   const finish=['stop','length','tool_calls','function_call','content_filter'].includes(choice?.finish_reason)
    ?choice.finish_reason:'OTHER'
   const bytesOut=typeof msg?.content==='string'?Buffer.byteLength(msg.content):null
   const record=(code:string,field?:string)=>emit({event:'OUTPUT_BOUNDARY',stage,code,field,
    bytes:bytesOut,completionTokens:u.completion_tokens,reasoningTokens:r??null,finish})
   function checkOutput(ok:unknown,code:string):asserts ok{
    if(!ok){record(code);throw Error('OUTPUT')}
   }
   checkOutput(reply.model===model,'MODEL_MISMATCH')
   checkOutput(Array.isArray(reply.choices)&&reply.choices.length===1,'CHOICE_COUNT')
   checkOutput(finish==='stop','FINISH_REASON')
   checkOutput(msg?.role==='assistant','MESSAGE_ROLE')
   checkOutput(!msg.tool_calls,'UNEXPECTED_TOOL_CALL')
   checkOutput(!msg.function_call,'UNEXPECTED_FUNCTION_CALL')
   checkOutput(!(msg as any).refusal,'REFUSAL')
   checkOutput(typeof msg.content==='string','CONTENT_TYPE')
   // Only action_v1 uses the Action decoder. Preserve legacy content ceilings.
   checkOutput(bytesOut!==null&&bytesOut<=(typed?actionContentBytes:planner?768:1024),'CONTENT_BYTE_LIMIT')
   let value
   if(typed){
    value=decodeAction(msg.content,record)
    requireDemo(value,'OUTPUT')
   }else{
    try{value=JSON.parse(msg.content)}catch{record('JSON_PARSE');throw Error('OUTPUT')}
   }
   checkOutput(valid(body.response_format.json_schema.schema,value),'WIRE_SCHEMA_INVALID')
   if(!typed)checkOutput(valid(planner?intentSchema:composeSchema,value),'WIRE_SCHEMA_INVALID')
   if(!planner)compose(value,input.cards)
   record('OK')
   reason='STALE'
   requireDemo(await b.guard(),'STALE')
   guard()
   if(typed)b.completion?.(u.completion_tokens)
   plannerDone=planner
   once(file(held+'.settled'),{at:Date.now(),schema:true,stage})
   emit({stage,accepted:true,...typed?{action:value.action}:planner?{intent:value.intent,uncertain:value.uncertain,fields:value.fields.map((f:{key:string})=>f.key)}:{cards:value.cards.length}})
   if(!action&&times.length>=available)stop('CAP')
   return typed?msg.content:value
  }catch(e){
   if(held&&!existsSync(file(held+'.settled')))once(file(held+'.unknown'),{at:Date.now(),status})
   stop(status>=400?'HTTP_'+status:e instanceof Error&&/^(CAP|STOP|SCOPE|QUOTA|PRIVACY|FACTS|OVER|STALE|WIRE_PIN|STAGE|OUTPUT)$/.test(e.message)?e.message:reason)
   if(action&&!planner&&status===200&&reason==='OUTPUT'&&!signal.aborted&&!existsSync(join(base,'STOP'))&&isDeepStrictEqual(p,read())&&Date.now()<deadline&&await b.guard())
     throw new ComposerUnavailable()
   throw Error('DEMO_STOP')
  }finally{
   signal.removeEventListener('abort',abort);clearTimeout(limit);busy=false;current=undefined
   if(closed)close()
  }
 }
 dispatch.diagnose=(reason,failure)=>emit({event:'POLICY',reason,...(failure?{key:failure.key,tag:failure.tag,code:failure.code}:{})})
 dispatch.finish=(id?:string)=>{if(!busy&&id===turn)turn=''}
 if(action){
  dispatch.fixtureVersion='action_v1'
  dispatch.actionLog=(status,reason,ignored)=>emit({event:'POLICY',status,reason,ignored})
 }
 function bind(name:string,id:string,actor:string){
  check()
  const next=sequence.indexOf(name)
  requireDemo(action&&!turn&&!busy&&id&&actor&&(next===index+1||index===0&&next===2)&&next>=0&&(!owner||actor===owner),'SCOPE')
  index=next;asked=false;finalSent=false;ticket={id,owner:actor}
 }
 return {dispatch,stop,available,bind}
}
export function demoMock(base:string,p:Permit,read:()=>Permit,send:Send,emit:Event){
 return session(base,p,read,send,()=>'test-only',emit)
}
export function openDemo(port:FixtureModel,p:Permit,identity:()=>string,emit:Event){
 const action=p.campaign===integrated
 const image=action?'action-integrated-v1':'typed-demo-v3'
 const read=()=>JSON.parse(readFileSync(join(root,'typed-permit.json'),'utf8'))
 const guard=()=>requireDemo(process.platform==='win32'&&userInfo().username==='TraViSL06Run'&&
   fileURLToPath(import.meta.url)===join(root,image,'apps/api/dist/evaluation/ai-demo.js')&&
   process.argv[1]===join(root,image,'apps/api/evaluation',action?'sl06.integrated.mjs':'sl06.demo.mjs')&&
   !process.env.GROQ_API_KEY&&process.env.AI_LIVE_ENABLED==='false'&&process.env.WEATHER_LIVE_ENABLED==='false'&&
   process.env.SL06_CALIBRATION==='false'&&p.snapshot===identity(),'IDENTITY')
 guard()
 requireDemo(!port.semantic,'BUSY')
 const demo=session(root,p,read,fetch,()=>{
   guard()
   return parseEnv(readFileSync(join(root,'calibration.env'),'utf8')).GROQ_API_KEY!
 },emit)
 port.semantic=demo.dispatch
 emit({event:'BUDGET',role:p.role,remaining:demo.available})
 return Object.assign(()=>{demo.stop();if(port.semantic===demo.dispatch)port.semantic=undefined},{bind:demo.bind})
}
