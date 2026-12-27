import test from 'node:test'
import assert from 'node:assert/strict'
import {connect,liveModel,steady,usageOf,wire} from '../../dist/modules/assistant/model/live-model.js'
import {valid} from '../../dist/modules/assistant/model/json-schema.js'
import {readRoom,roomSchema} from '../../dist/modules/assistant/chat/room-reader.js'
const ask={version:'room-v1',today:'2026-12-26',text:'phòng có wifi',current:{city:'Đà Lạt',checkIn:null,checkOut:null,guests:2},hasResults:false,places:[],hotels:[],cities:[]}
const facts={version:'trip-final-v1',text:'x',pace:'NORMAL',interests:[],days:[]},signal=new AbortController().signal
const reply=(content,extra={})=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(content)}}],usage:{total_tokens:9},...extra})
test('ten requests a minute, the note leaves room, and nothing secret is logged',async()=>{
  let at=0,calls=[];const logs=[]
  const m=connect({provider:'groq',key:'k-secret',now:()=>at,log:o=>logs.push(o),send:async(url,init)=>{calls.push([url,init]);return reply(readRoom(ask))}})
  assert.deepEqual(await m.room(ask,signal),readRoom(ask))
  for(let i=0;i<6;i++)await m.room(ask,signal)
  await assert.rejects(m.trip(facts,signal),/RATE/)
  for(let i=0;i<3;i++)await m.room(ask,signal)
  await assert.rejects(m.room(ask,signal),/RATE/);assert.equal(calls.length,10)
  at=60000;await m.room(ask,signal);assert.equal(calls.length,11)
  assert.ok(calls.every(([url,i])=>url.startsWith('https://api.groq.com/')&&!i.body.includes('k-secret')&&i.redirect==='error'))
  assert.ok(!JSON.stringify(logs).includes('k-secret')&&!JSON.stringify(logs).includes('wifi'))
})
test('refusals, cut replies and 429 fail closed, and 429 pauses',async()=>{
  let at=0,n=0,next
  const m=connect({provider:'groq',key:'k',now:()=>at,send:async()=>{n++;return next()}})
  next=()=>reply({},{choices:[{finish_reason:'length',message:{content:'{}'}}]});await assert.rejects(m.room(ask,signal),/PROVIDER/)
  next=()=>new Response('',{status:429,headers:{'retry-after':'7'}});await assert.rejects(m.room(ask,signal),/PROVIDER/)
  next=()=>reply(readRoom(ask));at=6999;await assert.rejects(m.room(ask,signal),/RATE/);assert.equal(n,2)
  at=7000;await m.room(ask,signal);assert.equal(n,3)
})
test('live is explicit, local and needs a key',()=>{
  assert.equal(liveModel({}),null);assert.equal(liveModel({AI_LIVE_ENABLED:'false',GROQ_API_KEY:'k'}),null)
  const env={AI_LIVE_ENABLED:'true',BIND_HOST:'127.0.0.1',AI_PROVIDER:'groq',GROQ_API_KEY:'k'}
  assert.ok(liveModel(env).room)
  assert.equal(liveModel({...env,AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'d'}).live.model,'deepseek-flash')
  assert.throws(()=>liveModel({...env,AI_PROVIDER:'deepseek'}))
  for(const bad of [{CI:'1'},{NODE_TEST_CONTEXT:'x'},{BIND_HOST:'0.0.0.0'},{GROQ_API_KEY:''},{AI_LIVE_ENABLED:'yes'},{AI_PROVIDER:'other'},{AI_PROVIDER:undefined}])assert.throws(()=>liveModel({...env,...bad}))
  assert.ok(!/maxLength|minimum|maxItems|"format"/.test(JSON.stringify(wire(roomSchema))))
  assert.deepEqual(wire(roomSchema).required,roomSchema.required)
})
test('DeepSeek gets the schema in words, gaps are filled, junk is refused and a day has a ceiling',async()=>{
  let body,next;const m=connect({provider:'deepseek',key:'k',perDay:4,now:()=>0,send:async(url,i)=>{assert.ok(url.startsWith('https://api.deepseek.com/'));body=JSON.parse(i.body);return next()}})
  next=()=>reply({intent:'FIND',capVnd:1500000,capPer:null,desk:true})
  const wish=await m.room(ask,signal)
  assert.deepEqual([wish.capVnd,wish.capPer,wish.version,wish.near,'desk' in wish],[1500000,'NIGHT','room-v1',null,false]);assert.ok(valid(roomSchema,wish))
  assert.deepEqual([body.model,body.thinking.type,body.response_format.type],['deepseek-flash','disabled','json_object']);assert.match(body.messages[0].content,/"capPer"/)
  next=()=>reply({intent:'BOOK_NOW'});assert.ok(!valid(roomSchema,await m.room(ask,signal)))
  next=()=>Response.json({choices:[{finish_reason:'stop',message:{content:'   '}}]});await assert.rejects(m.room(ask,signal))
  next=()=>reply([1]);await assert.rejects(m.room(ask,signal),/PROVIDER/)
  await assert.rejects(m.room(ask,signal),/RATE/)
})
test('what stays the same goes first so the provider can reuse it, and its own token count is kept',async()=>{
  let body;const m=connect({provider:'deepseek',key:'k',send:async(_,i)=>{body=JSON.parse(i.body);return reply(readRoom(ask),{usage:{total_tokens:120,prompt_tokens:100,completion_tokens:20}})}})
  const wish=await m.room(ask,signal),sent=JSON.parse(body.messages[1].content)
  assert.deepEqual(Object.keys(sent),['version','cities','places','hotels','today','hasResults','current','text']);assert.deepEqual(sent,ask)
  assert.deepEqual(usageOf.get(wish),{input:100,output:20})
  assert.deepEqual(Object.keys(steady({text:'x',days:[],version:'v'})),['version','days','text'])
})
