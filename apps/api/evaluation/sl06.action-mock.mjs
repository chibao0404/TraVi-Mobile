import Groq from 'groq-sdk'
import {actionBody,ComposerUnavailable} from '../dist/modules/assistant/action/action-wire.js'
import {demoBody,safeInput} from '../dist/evaluation/ai-demo.js'
import {endpoint} from '../dist/evaluation/ai-admission.js'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

// Installed only on a local fixture server. The SDK fetch cannot leave this process.
export function offlinePort(reply,emit){
 const turns=new Map()
 const dispatch=async(stage,input,signal,b)=>{
  const planner=stage==='planner'
  const body=planner?actionBody(safeInput(stage,input)):demoBody(stage,input)
  const raw=JSON.stringify(body),bytes=Buffer.byteLength(raw),cap=bytes+512+body.max_completion_tokens
  const total=(turns.get(b.id)??0)+cap
  assert.equal(turns.has(b.id),!planner)
  assert(bytes+512<=4096&&total<=7000,'WIRE_CAP '+total)
  turns.set(b.id,total)
  let called=false
  const client=new Groq({apiKey:'mock-only',maxRetries:0,logLevel:'off',timeout:15000,baseURL:new URL(endpoint).origin,
   fetch:async(url,init)=>{
    assert(!called&&String(url)===endpoint&&init.method==='POST'&&init.body===raw)
    called=true
    assert(!signal.aborted&&await b.guard())
    assert(!raw.includes(b.id)&&!raw.includes(b.ownerId))
    emit({stage,bytes,cap,total,hash:createHash('sha256').update(init.body).digest('hex')})
    const content=await reply(stage,JSON.parse(body.messages[1].content))
    if(content instanceof Response)return content
    return new Response(JSON.stringify({model:body.model,choices:[{finish_reason:'stop',message:{role:'assistant',content}}]}),{headers:{'content-type':'application/json'}})
   }})
  const response=await client.chat.completions.create(body,{signal}).catch(error=>{
   if(!planner&&error instanceof Groq.APIError&&error.status===503)throw new ComposerUnavailable()
   throw error
  })
  assert(called&&response.model===body.model&&response.choices.length===1&&response.choices[0].finish_reason==='stop')
  const text=response.choices[0].message.content
  if(planner)return text
  try{return JSON.parse(text)}catch{throw new ComposerUnavailable()}
 }
 dispatch.fixtureVersion='action_v1'
 dispatch.finish=id=>turns.delete(id)
 return dispatch
}
export const totals=({cards})=>JSON.stringify({version:'compose-v3',cards:cards.map(({alias})=>({alias,reason:'TOTAL'}))})
