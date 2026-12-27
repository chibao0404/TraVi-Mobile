import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fixtureRoom,type RoomPort} from '../chat/room-reader.js'
import {fixtureTrip,type TripPort} from '../chat/trip-reader.js'
import {fixtureWeather,type WeatherPort} from '../chat/weather-tips.js'
import {fixtureSemantic} from '../intent/semantic.js'
import {active,lockAdmission,occupied} from './admission.js'
import {fixtureAccount,fixtureRates,microUsd,reserve,settle} from './budget.js'
import {usageOf} from './live-model.js'
import {type AssistantPort,checkFinal,localPort} from './local-model.js'

const model='openai/gpt-oss-120b'
type Stage='planner'|'final'
type Port=(stage:Stage,partition:unknown,signal:AbortSignal)=>Promise<unknown>
// The installed adapter is local only. Tests inject a separate synthetic untrusted output.
@Injectable()
export class FixtureModel{
 // Server composition root only. A configured transport never falls back to fixture.
 semantic?: ((stage:Stage,input:any,signal:AbortSignal,binding:{id:string,ownerId:string,revision:number,until:number,guard:()=>Promise<unknown>,completion?:(tokens:number)=>void})=>Promise<unknown>) & {fixtureVersion?:"action_v1",actionLog?:(status:string,reason:string,ignored:string[])=>void,finish?:(turnId?:string)=>void,diagnose?:import('../intent/intent.js').Diagnose}
 private failures=0
 private blockedUntil=0
 constructor(private db:PrismaClient){}
 provider:AssistantPort=localPort
 transport:Port=async(stage,data:any,signal)=>stage==='planner'&&data.version==='lodging-v2'
   ?fixtureSemantic(data):data.version?.startsWith('trip-')?this.trip(data,signal):data.version==='room-v1'?this.room(data,signal):data.version==='weather-v1'?this.tips(data,signal):this.provider[stage](data,signal)
 // The one place to plug in a real model for trips. Its output is validated and can never set prices or book.
 trip:TripPort=fixtureTrip
 // Same for room searches: it only turns a message into wishes.
 room:RoomPort=fixtureRoom
 // Same for the weather of a booked stay: it proposes, the server checks and words the answer.
 tips:WeatherPort=fixtureWeather
 /** Name of the real model behind trip and room, for the usage ledger. */
 live?:{model:string,pricing:string}
 async call(stage:Stage,id:string,ownerId:string,revision:number,input:any,guard:()=>Promise<unknown>,dispatch=this.semantic){
   const blocked=()=>this.blockedUntil>Date.now()
   if(blocked())throw Error('BREAKER')
   const callNumber=stage==='planner'?1:2
   const partition=input
   const trip=!!input.version?.startsWith('trip-')||input.version==='room-v1'||input.version==='weather-v1'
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
     await tx.usageLedger.create({data:{id:randomUUID(),ownerId,...key,modelId:trip&&this.live?this.live.model:semantic||trip?'mock':model,pricingVersion:trip&&this.live?this.live.pricing:'fixture-zero-v1',
       state:'RESERVED',reservedMicroUsd:held,inputTokens,outputTokens:maxOutput}})
     return +row.leaseUntil
   })
   let timer:ReturnType<typeof setTimeout>|undefined
   try{
     const ms=Math.min(until-Date.now(),trip?10000:15000)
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
     const real=result&&typeof result==='object'?usageOf.get(result):undefined,count=measured??real?.output??Buffer.byteLength(JSON.stringify(result))
     if(count>maxOutput||Date.now()>=until)throw Error('LIMIT')
     await this.db.$transaction(async tx=>{
       const actual=microUsd({input:inputTokens,output:count},fixtureRates)
       const r=await tx.usageLedger.updateMany({where:{...key,state:'RESERVED'},data:{state:'SETTLED',...(real?{inputTokens:real.input}:{}),outputTokens:count,actualMicroUsd:actual}})
       if(!r.count)throw Error('EXPIRED')
       await settle(tx,at,fixtureAccount,held,actual)
     })
     if(stage==='final'&&!semantic&&!trip){
       const answer=checkFinal(result,input.facts)
       this.failures=0
       return answer
     }
     if(semantic||trip)this.failures=0
     return result as any
   }catch(e){
     if(++this.failures>=5){this.blockedUntil=Date.now()+60000;this.failures=0}
     await this.db.usageLedger.updateMany({where:{...key,state:'RESERVED'},data:{state:'UNKNOWN'}})
     throw e
   }finally{clearTimeout(timer)}
 }
}
