import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {isDeepStrictEqual as same} from 'node:util'
import {plan} from '../intent/policy.js'
import {valid} from './json-schema.js'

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
const local=createRequire(import.meta.url)
const schema=local('../../../../../../packages/contracts/spec/ai/text_final.schema.json')
const registry=local('../../../../../../packages/contracts/spec/ai/tools.json')
export function projection(out:any,change?:Record<string,unknown>){
 const patch=change&&out.proposedPatch?{sort:null,locationId:null,checkIn:null,checkOut:null,guests:null,budgetTotalVnd:null,
   ...change,changedFields:Object.keys(change)}:null
 return {status:out.status,summary:out.summary,evidenceRefs:out.evidenceRefs,roomIds:out.roomCards.map((r:any)=>r.room.id),
   actions:out.actions.map(({type,resourceId}:any)=>({type,resourceId})),warnings:out.warnings,proposedPatch:patch}
}
