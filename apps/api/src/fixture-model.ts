import {PrismaClient,type Prisma} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {Injectable} from '@nestjs/common'
import {isDeepStrictEqual as same} from 'node:util'
import {fixtureSemantic} from './semantic.js'
import {plan} from './assistant-policy.js'
import {readFileSync} from 'node:fs'

type Intent=ReturnType<typeof plan>
type Offer={name:string,args:Record<string,string>}
type PlannerRequest={criteria:any,orderedRoomIds:string[],text:string,recent:unknown[],offers:Offer[]}
type Composition=ReturnType<typeof projection>
export interface AssistantPort{
 planner(input:PlannerRequest,signal:AbortSignal):Promise<unknown>
 final(input:{facts:Composition},signal:AbortSignal):Promise<unknown>
}
export function fixtureMode(){
 if(process.env.SL06_FIXTURE_CONTROL&&process.env.WEATHER_LIVE_ENABLED==='false'&&process.env.BIND_HOST==='127.0.0.1'){
   try{return readFileSync(process.env.SL06_FIXTURE_CONTROL,'utf8').trim()}catch{return ''}
 }
 return ''
}
export const localPort:AssistantPort={
 async planner({criteria,text,offers},signal){
   if(fixtureMode()==='slow')await new Promise<void>((resolve,reject)=>{
     const t=setTimeout(resolve,8500)
     signal.addEventListener('abort',()=>{clearTimeout(t);reject(Error('ABORT'))},{once:true})
   })
   const decision=plan(text,criteria)
   const read=offers.find(o=>o.name===decision.tool)
   return {read:read??null,change:decision.change??null}
 },
 async final({facts}){
   if(fixtureMode()==='error')throw Error('FIXTURE_FAILURE')
   return {...facts,summary:fixtureMode()==='invalid'?'Miễn phí':'',evidenceRefs:[...facts.evidenceRefs].reverse()}
 }
}
export function checkRead(output:any,request:PlannerRequest,policy:Intent){
 if(!output||!same(Object.keys(output).sort(),['change','read'])||!same(output.change,policy.change??null))throw Error('PLAN')
 const read=output.read
 if(read===null){
   if(request.offers.length)throw Error('MISSING_TOOL')
   return undefined
 }
 const rule=registry.find((t:any)=>t.function.name===read?.name)?.function.parameters
 if(!rule||!valid(rule,read.args)||!request.offers.some(x=>same(x,read)))throw Error('INVALID_ARGUMENTS')
 return read as Offer
}
export function checkFinal(output:any,facts:Composition){
 const seen=new Set<string>()
 for(const a of facts.actions){
   if(a.type!=='OPEN_ROOM'&&a.type!=='REVIEW_QUOTE')continue
   const key=a.type+':'+a.resourceId
   if(!facts.roomIds.includes(a.resourceId)||seen.has(key))throw Error('INVALID_FACT')
   seen.add(key)
 }
 if(!valid(schema,output)||!['',facts.summary].includes(output.summary))throw Error('INVALID_SCHEMA')
 // Evidence order has no meaning. Room rank and action order do.
 const ordered=(p:any)=>({...p,summary:facts.summary,evidenceRefs:[...p.evidenceRefs].sort()})
 if(!same(ordered(output),ordered(facts)))throw Error('INVALID_FACT')
 return {...output,summary:output.summary||facts.summary}
}
const active=new Map<string,string>()
// Called while holding the same admission lock in both text and media controllers.
export async function detached(tx:Prisma.TransactionClient){
 const ids=[...active.values()]
 if(!ids.length)return 0
 const current=await tx.conversationTurn.count({where:{id:{in:ids},state:'PROCESSING'}})
 return ids.length-current
}
export function occupied(owner:string){return active.has(owner)||active.size>=2}

import {reserve,settle,fixtureAccount,fixtureRates,microUsd} from './assistant-budget.js'
const local=createRequire(import.meta.url)
const schema=local('../../../packages/contracts/spec/ai/text_final.schema.json')
const registry=local('../../../packages/contracts/spec/ai/tools.json')

const model='openai/gpt-oss-120b'
type Stage='planner'|'final'
type Port=(stage:Stage,partition:unknown,signal:AbortSignal)=>Promise<unknown>
export const lockAdmission=(tx:Prisma.TransactionClient)=>tx.$executeRaw`SELECT pg_advisory_xact_lock(600610)`
export function valid(rule:any,x:any):boolean{
 if(rule.anyOf)return rule.anyOf.some((r:any)=>valid(r,x))
 if(rule.enum&&!rule.enum.includes(x))return false
 switch(rule.type){
 case 'null':return x===null
 case 'boolean':return typeof x==='boolean'
 case 'integer':return Number.isSafeInteger(x)&&x>=(rule.minimum??-Infinity)&&x<=(rule.maximum??Infinity)
 case 'string':return typeof x==='string'&&x.length<=(rule.maxLength??Infinity)&&
   (rule.format!=='uuid'||/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x))&&
   (rule.format!=='date'||/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x))
 case 'array':return Array.isArray(x)&&x.length<=(rule.maxItems??Infinity)&&x.every(i=>valid(rule.items,i))
 case 'object':return x!==null&&typeof x==='object'&&!Array.isArray(x)&&rule.required.every((k:string)=>Object.hasOwn(x,k))&&
   Object.keys(x).every(k=>Object.hasOwn(rule.properties,k)&&valid(rule.properties[k],x[k]))
 default:return false
 }
}
export function projection(out:any,change?:Record<string,unknown>){
 const patch=change&&out.proposedPatch?{sort:null,locationId:null,checkIn:null,checkOut:null,guests:null,budgetTotalVnd:null,
   ...change,changedFields:Object.keys(change)}:null
 return {status:out.status,summary:out.summary,evidenceRefs:out.evidenceRefs,roomIds:out.roomCards.map((r:any)=>r.room.id),
   actions:out.actions.map(({type,resourceId}:any)=>({type,resourceId})),warnings:out.warnings,proposedPatch:patch}
}
// The installed adapter is local only. Tests inject a separate synthetic untrusted output.
@Injectable()
export class FixtureModel{
 // Server composition root only. A configured transport never falls back to fixture.
 semantic?: ((stage:Stage,input:any,signal:AbortSignal,binding:{id:string,ownerId:string,revision:number,until:number,guard:()=>Promise<unknown>,completion?:(tokens:number)=>void})=>Promise<unknown>) & {fixtureVersion?:"action_v1",actionLog?:(status:string,reason:string,ignored:string[])=>void,finish?:(turnId?:string)=>void,diagnose?:import('./assistant-intent.js').Diagnose}
 private failures=0
 private blockedUntil=0
 constructor(private db:PrismaClient){}
 provider:AssistantPort=localPort
 transport:Port=async(stage,data:any,signal)=>stage==='planner'&&data.version==='lodging-v2'
   ?fixtureSemantic(data):this.provider[stage](data,signal)
 async call(stage:Stage,id:string,ownerId:string,revision:number,input:any,guard:()=>Promise<unknown>,dispatch=this.semantic){
   const blocked=()=>this.blockedUntil>Date.now()
   if(blocked())throw Error('BREAKER')
   const callNumber=stage==='planner'?1:2
   const partition=input
   const semantic=input.version==='plan-context-v3'||input.version==='compose-context-v3'
   // Use UTF-8 estimates for fixtures without measured usage. Reservations stay unchanged.
   const inputTokens=Buffer.byteLength(JSON.stringify(partition))
   const maxOutput=stage==='planner'?768:1024
   if(inputTokens>4096)throw Error('TOKEN_LIMIT')
   const key={workflowId:id,callNumber}
   const at=new Date()
   const held=microUsd({input:inputTokens,output:maxOutput},fixtureRates)
   const until=await this.db.$transaction(async tx=>{
     await lockAdmission(tx)
     if(occupied(ownerId))throw Error("BUSY")
     const row=await tx.conversationTurn.findFirst({where:{id,ownerId,contextRevision:revision,state:'PROCESSING',
       leaseUntil:{gt:new Date()},searchContext:{revision,expiresAt:{gt:new Date()}}}})
     if(!row?.leaseUntil||blocked())throw Error('STALE')
     // Deterministic fixture costs exactly zero. No paid path or live credentials.
     const calls=await tx.usageLedger.findMany({where:{workflowId:id}})
     if(calls.length!==callNumber-1||calls.some(c=>c.state!=='SETTLED')||
        calls.reduce((n,c)=>n+(c.inputTokens??0),inputTokens)>10000||
        calls.reduce((n,c)=>n+(c.outputTokens??0),maxOutput)>2560)throw Error('TURN_LIMIT')
     await reserve(tx,at,fixtureAccount,held)
     await tx.usageLedger.create({data:{id:randomUUID(),ownerId,...key,modelId:semantic?'mock':model,pricingVersion:'fixture-zero-v1',
       state:'RESERVED',reservedMicroUsd:held,inputTokens,outputTokens:maxOutput}})
     return +row.leaseUntil
   })
   let timer:ReturnType<typeof setTimeout>|undefined
   try{
     const ms=Math.min(until-Date.now(),15000)
     if(ms<=0)throw Error('TIMEOUT')
     const cancel=new AbortController()
     const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{cancel.abort();reject(Error('TIMEOUT'))},ms)})
     if(!await guard()||Date.now()>=until||occupied(ownerId)||cancel.signal.aborted)throw Error('CLOSED')
     active.set(ownerId,id)
     // Only the trusted Action transport supplies this per-call measurement.
     let measured:number|undefined
     const completion=(tokens:number)=>{
       if(!semantic||stage!=='planner'||dispatch?.fixtureVersion!=='action_v1'||measured!==undefined||
          !Number.isSafeInteger(tokens)||tokens<1||tokens>maxOutput)throw Error('LIMIT')
       measured=tokens
     }
     const attempt=Promise.resolve().then(()=>semantic?dispatch!(stage,structuredClone(partition),cancel.signal,{id,ownerId,revision,until,guard,completion})
       :this.transport(stage,structuredClone(partition),cancel.signal))
       .finally(()=>{if(active.get(ownerId)===id)active.delete(ownerId)})
     const result=await Promise.race([attempt,timeout])
     const count=measured??Buffer.byteLength(JSON.stringify(result))
     if(count>maxOutput||Date.now()>=until)throw Error('LIMIT')
     await this.db.$transaction(async tx=>{
       const actual=microUsd({input:inputTokens,output:count},fixtureRates)
       const r=await tx.usageLedger.updateMany({where:{...key,state:'RESERVED'},data:{state:'SETTLED',outputTokens:count,actualMicroUsd:actual}})
       if(!r.count)throw Error('EXPIRED')
       await settle(tx,at,fixtureAccount,held,actual)
     })
     if(stage==='final'&&!semantic){
       const answer=checkFinal(result,input.facts)
       this.failures=0
       return answer
     }
     if(semantic)this.failures=0
     return result as any
   }catch(e){
     if(++this.failures>=5){this.blockedUntil=Date.now()+60000;this.failures=0}
     await this.db.usageLedger.updateMany({where:{...key,state:'RESERVED'},data:{state:'UNKNOWN'}})
     throw e
   }finally{clearTimeout(timer)}
 }
}
