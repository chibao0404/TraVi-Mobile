import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {WeatherService} from '../../dist/modules/weather/weather.service.js'
import {fixture} from '../../dist/modules/weather/weather.adapters.js'
import {ComposerUnavailable} from '../../dist/modules/assistant/action/action-wire.js'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
test('Gate 2 S15 · no transport injection except explicit failure probes',async t=>{
 const url=new URL(process.env.DATABASE_URL)
 assert(url.hostname==='127.0.0.1'&&url.port!=='5432'&&/^\/action_[a-f0-9]+$/.test(url.pathname))
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
 assert.equal(process.env.WEATHER_LIVE_ENABLED,'false')
 const db=openDatabase(url.href),other=openDatabase(url.href),app=await createApp(db)
 t.after(async()=>{await app.close();await db.$disconnect();await other.$disconnect()})
 assert.equal(await db.location.count(),0)
 const seed=await seedCatalog(db)
 const criteria={...draft,checkIn:'2026-12-28',checkOut:'2026-12-30',budgetTotalVnd:2000000}
 const offset=(Date.parse(criteria.checkIn)-Date.parse(seed.checkIn))/86400000
 if(offset)await db.$transaction(async tx=>{
  for(const days of [10000,offset-10000]){
   await tx.$executeRaw`UPDATE inventory_day SET date=date+${days}::integer`
   await tx.$executeRaw`UPDATE rate_day SET date=date+${days}::integer`
  }
 })
 const inventory=()=>other.inventoryDay.findMany({orderBy:[{roomId:'asc'},{date:'asc'}]})
 const original=await inventory()
 await app.listen(0,'127.0.0.1')
 const base=await app.getUrl()+'/api/v1/',turn='assistant/turns'
 const port=app.get(FixtureModel),weather=app.get(WeatherService)
 assert.equal(port.semantic,undefined)
 const fixtureAdapter=fixture(criteria.checkIn)
 weather.adapter=fixtureAdapter
 const log=[]
 const transport=port.transport
 port.transport=async(stage,data,signal)=>{
  const result=await transport(stage,data,signal)
  log.push({stage,tool:result.read?.name})
  return result
 }
 const normal=port.transport
 async function user(registered=false,scope=blankScope){
  const auth=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({returnSecureToken:true,...registered?{email:randomUUID()+'@example.test',password:randomUUID()}:{} })})
  assert.equal(auth.status,200)
  const {idToken}=await auth.json()
  const api=async(path,method='GET',payload,status=200)=>{
   const res=await fetch(base+path,{method,body:JSON.stringify(payload),headers:{authorization:'Bearer '+idToken,'content-type':'application/json','Idempotency-Key':randomUUID()}})
   const result=await res.json()
   assert.equal(res.status,status,path.split('/')[0]+' '+result.error?.code)
   return result.data
  }
  const ctx=await api('contexts','POST',{scope,criteria},201),path='contexts/'+ctx.id
  const body=(text,params={})=>({turnId:randomUUID(),contextId:ctx.id,contextRevision:1,text,inputSource:'TEXT',resultSetId:null,analysisId:null,...params})
  const submit=async(text,params={})=>{
   log.length=0
   const q=body(text,params)
   await api(turn,'POST',q,202)
   for(let n=0;n<150;n++){
    const row=await api(turn+'/'+q.turnId)
    if(row.state!=='PROCESSING')return row
    await sleep(40)
   }
   throw Error('timeout')
  }
  return {api,ctx,path,submit,body}
 }
 const read={expectedRevision:1,limit:20,cursor:null}
 const getVersion=async row=>(await other.conversationTurn.findUniqueOrThrow({where:{id:row.id}})).promptVersion
 const noWrite=async()=>{
  assert.deepEqual(await inventory(),original)
  assert.equal(await other.booking.count(),0)
  assert.equal(await other.quote.count(),0)
 }
 await t.test('G2-W1 · E05.05 partial forecast checkout metadata, no inferred amenities or policy',async()=>{
  const u=await user()
  weather.adapter={...fixtureAdapter,read:async(...args)=>(await fixtureAdapter.read(...args)).slice(0,2)}
  try{
   const row=await u.submit('Thời tiết kỳ lưu trú này thế nào?')
   const r=row.response
   assert.equal(r.status,'ANSWER')
   assert.equal(r.evidence[0].kind,'WEATHER')
   assert.equal(r.evidence[0].observedAt,(await other.forecastSnapshot.findFirstOrThrow()).fetchedAt.toISOString())
   assert.deepEqual(r.warnings,['Dữ liệu mô phỏng'])
   assert.match(r.summary,/2\/3/)
   assert.match(r.summary,/30\/12/)
   assert.doesNotMatch(r.summary,/wi-fi|chính sách|bàn làm việc/i)
  }finally{weather.adapter=fixtureAdapter;await other.forecastSnapshot.deleteMany()}
 })
 await t.test('G2-W2 · E05.06 revision race discards forecast and fetches new period',async()=>{
  const u=await user(),old=weather.get.bind(weather)
  let resume,started
  const wait=new Promise(r=>{resume=r}),entered=new Promise(r=>{started=r})
  weather.get=async q=>{const value=await old(q);started();await wait;return value}
  try{
   const pending=u.submit('Thời tiết kỳ này')
   await Promise.race([entered,sleep(3000).then(()=>{throw Error('forecast not reached')})])
   const next={...criteria,checkIn:'2026-12-29'}
   await u.api(u.path,'PATCH',{expectedRevision:1,scope:blankScope,criteria:next,source:'FORM',proposalId:null})
   resume()
   const prior=await pending
   assert.equal(prior.state,'STALE');assert.equal(prior.response,null)
   const now=await u.submit('Thời tiết kỳ này',{contextRevision:2})
   assert.equal(now.response.contextRevision,2)
   assert.doesNotMatch(now.response.evidence[0].excerpt,/2026-12-28/)
   assert.match(now.response.evidence[0].excerpt,/2026-12-30/)
  }finally{resume();weather.get=old}
 })
 const matrix=[
  ['search','Tìm phòng phù hợp ngân sách','search_rooms'],
  ['sort','Rẻ hơn, giữ ngày',null],
  ['weather','Thời tiết kỳ này','get_weather'],
  ['policy','Chính sách hủy phòng Gỗ','get_room_details'],
  ['details','Phòng Gỗ có bàn làm việc không?','get_room_details'],
  ['booking draft','Đặt phòng Gỗ','prepare_booking_draft'],
  ['quote','Báo giá phòng Gỗ','get_quote']
 ]
 for(const [id,text,tool] of matrix)await t.test('G2-N · same TEXT N shape · '+id,async()=>{
  const u=await user(),row=await u.submit(text),r=row.response
  assert.equal(await getVersion(row),'text-planner-v1')
  assert.equal(r.status,'ANSWER')
  assert.equal(log[0]?.tool??null,tool)
  assert.equal(log.filter(x=>x.stage==='planner').length,1)
  if(id==='search'){
   assert.deepEqual(r.roomCards.map(x=>[x.room.name,x.price.totalVnd]),[['Phòng Sáng',1600000],['Phòng Gỗ',1800000]])
   assert.deepEqual(row.displayV1.criteria,criteria)
  }
  if(id==='sort'){
   const p=r.proposedPatch
   assert.equal(p.requiresConfirmation,false)
   assert.deepEqual(p.criteria,{...criteria,sort:'PRICE_ASC'})
   const patch={expectedRevision:1,criteria:p.criteria,scope:blankScope,source:'CHAT_CONFIRMED',proposalId:p.proposalId}
   const updated=await u.api(u.path,'PATCH',patch)
   assert.equal(updated.revision,2);assert.deepEqual(updated.criteria,p.criteria)
   await u.api(u.path,'PATCH',patch,409)
   const page=await u.api(u.path+'/search','POST',{...read,expectedRevision:2})
   assert.deepEqual(page.criteria,p.criteria)
  }
  if(id==='policy')assert.equal(r.evidence.find(e=>e.kind==='POLICY').excerpt,r.roomCards[0].room.policy.summary)
  if(['quote','booking draft'].includes(id)){
   assert.equal(r.evidence[0].kind,'PRICE_PREVIEW')
   assert.equal(r.roomCards[0].price.totalVnd,1800000)
   assert.equal(r.actions[0].type,'REVIEW_QUOTE')
  }
  await noWrite()
 })
 await t.test('G2-S1 · client cannot select route, replay another principal or ask for unbound booking',async()=>{
  const a=await user(),b=await user()
  await a.api(turn,'POST',{...a.body('Tìm phòng'),fixtureVersion:'action_v1'},400)
  for(const [,text] of matrix)await b.api(turn,'POST',a.body(text),404)
  const row=await b.submit('Trạng thái booking')
  assert.equal(row.response.status,'NEEDS_INPUT')
  assert(!row.response.evidence.length)
 })
 await t.test('G2-C1 · default Composer unavailable after retrieval preserves verified cards with warning',async()=>{
  const u=await user()
  try{
   port.transport=async(stage,...args)=>{if(stage==='final')throw new ComposerUnavailable();return normal(stage,...args)}
   const r=(await u.submit('Tìm phòng')).response
   assert.equal(r.status,'ANSWER')
   assert.equal(r.roomCards.length,2)
   assert(r.warnings.length>0)
   assert.equal(log.length,1)
  }finally{port.transport=normal}
 })
 await t.test('G2-C2 · forged read tool and planner failure cannot retrieve or change criteria',async()=>{
  const u=await user()
  try{
   for(const response of [{read:{name:'write',args:{}},change:null},null]){
    port.transport=async()=>{if(!response)throw Error('PLANNER');return response}
    const r=(await u.submit('Tìm phòng')).response
    assert.equal(r.status,'DEGRADED');assert.equal(r.roomCards.length,0)
    assert.equal(await other.resultSet.count({where:{contextId:u.ctx.id}}),0)
    assert.deepEqual((await u.api(u.path)).criteria,criteria)
   }
  }finally{port.transport=normal}
 })
 await t.test('G2-R1 · stale set, foreign UID, wrong revision and ambiguous ordinal do not produce cards',async()=>{
  const a=await user(),b=await user()
  const page=await a.api(a.path+'/search','POST',read)
  const resultSetId=page.resultSetId
  const scoped={resultSetId}
  const ordinal=await a.submit('Phòng thứ hai',{...scoped})
  assert.equal(ordinal.response.status,'NEEDS_INPUT')
  const missing=await b.submit('Báo giá phòng Gỗ',scoped)
  assert.equal(missing.response.status,'NEEDS_INPUT')
  await other.resultSet.update({where:{id:resultSetId},data:{roomIds:[page.items[0].room.id]}})
  const wrong=await a.submit('Báo giá phòng Gỗ',scoped)
  assert.equal(wrong.response.status,'NEEDS_INPUT')
  await other.resultSet.update({where:{id:resultSetId},data:{expiresAt:new Date(0)}})
  const expired=await a.submit('Phòng Sáng có bàn làm việc không?',scoped)
  assert.equal(expired.response.status,'NEEDS_INPUT')
  await a.api(turn,'POST',a.body('Tìm phòng',{contextRevision:2}),409)
  for(const row of [ordinal,missing,wrong,expired])assert.equal(row.response.roomCards.length,0)
  await noWrite()
 })
 await t.test('G2-X · own stay weather and reads; foreign stay hidden; no chat write to stay',async()=>{
  const a=await user(true),b=await user(true)
  const page=await a.api(a.path+'/search','POST',read)
  const x=await a.api('stays','POST',{contextId:a.ctx.id,contextRevision:1,resultSetId:page.resultSetId,label:'Fixture X',candidateRoomIds:[page.items[0].room.id]},201)
  const scope={...blankScope,stayId:x.id}
  await b.api('contexts','POST',{scope,criteria},404)
  const ctx=await a.api('contexts','POST',{scope,criteria},201)
  const before=await other.stay.findUniqueOrThrow({where:{id:x.id}})
  const check=async(text)=> (await a.submit(text,{contextId:ctx.id})).response
  assert.equal((await check('Thời tiết kỳ lưu trú')).evidence[0].kind,'WEATHER')
  assert.equal((await check('Tìm phòng')).roomCards.length,2)
  assert.equal((await check('Ngân sách toàn kỳ 3 triệu')).proposedPatch,null)
  assert.deepEqual(await other.stay.findUniqueOrThrow({where:{id:x.id}}),before)
  await noWrite()
 })
 await t.test('G2-D · room scope resolves demonstrative to one authorized review target only',async()=>{
  const a=await user()
  const roomId=(await a.api(a.path+'/search','POST',read)).items[0].room.id
  const ctx=await a.api('contexts','POST',{criteria,scope:{...blankScope,roomId}},201)
  const r=(await a.submit('Đặt phòng này',{contextId:ctx.id})).response
  assert.deepEqual(r.actions.map(x=>[x.type,x.resourceId]),[['REVIEW_QUOTE',roomId]])
  assert.equal(r.evidence[0].kind,'PRICE_PREVIEW')
  await noWrite()
 })
 await t.test('G2-F · no fallback on forged facts, stale versions or quota',async()=>{
  for(const mode of ['forge','stale','quota']){
   const u=await user()
   try{
    port.transport=async(stage,...args)=>{
     const result=await normal(stage,...args)
     if(stage==='final'){
      if(mode==='forge')return {...result,summary:'Giá bằng 0'}
      if(mode==='quota')throw Error('QUOTA')
      await other.searchContext.update({where:{id:u.ctx.id},data:{revision:2}})
      throw new ComposerUnavailable()
     }
     return result
    }
    const r=await u.submit('Tìm phòng')
    if(mode==='stale'){assert.equal(r.state,'STALE');assert.equal(r.response,null)}
    else{assert.equal(r.response.status,'DEGRADED');assert.equal(r.response.roomCards.length,0)}
    assert.equal(await other.evidence.count({where:{turnId:r.id}}),0)
   }finally{port.transport=normal}
  }
 })
 await t.test('G2-P · private history and quota after repeated ambiguous ordinal turns',async()=>{
  const a=await user(),b=await user()
  const page1=await a.api(a.path+'/search','POST',read)
  const page2=await a.api(a.path+'/search','POST',read)
  assert.notEqual(page1.resultSetId,page2.resultSetId)
  for(const id of [page1.resultSetId,page2.resultSetId,null,page2.resultSetId,null]){
   const row=await a.submit('Phòng thứ hai',{resultSetId:id})
   assert.equal(row.response.status,'NEEDS_INPUT');assert.equal(row.response.roomCards.length,0)
   await b.api(turn+'/'+row.id,'GET',undefined,404)
  }
  // Fill the rest of the 20 messages a minute with finished turns, then the next one is refused.
  const sample=await other.conversationTurn.findFirstOrThrow({where:{contextId:a.ctx.id}})
  const {validatedResponse:_answer,...filler}=sample
  const extra=Array.from({length:15},()=>({...filler,id:randomUUID(),userText:null}))
  await other.conversationTurn.createMany({data:extra})
  await a.api(turn,'POST',a.body('Tìm phòng'),429)
  await other.conversationTurn.deleteMany({where:{id:{in:extra.map(x=>x.id)}}})
  await b.api(a.path+'/turns','GET',undefined,404)
  assert.equal((await a.api(a.path+'/turns')).items.length,5)
  assert.deepEqual((await a.api(a.path)).criteria,criteria)
  assert.equal(await other.resultSet.count({where:{contextId:a.ctx.id}}),2)
  await noWrite()
 })
 await t.test('G2-Y · own booking read-only, foreign context blocked, all unrelated tools denied',async()=>{
  const a=await user(true),b=await user(true)
  const page=await a.api(a.path+'/search','POST',read)
  const quote=await a.api('quotes','POST',{roomId:page.items[0].room.id,contextId:a.ctx.id,contextRevision:1,stayId:null,expectedStayRevision:null},201)
  const booking=await a.api('bookings','POST',{quoteId:quote.id,contextRevision:1,acceptedPolicyVersion:quote.policy.version},201)
  const scope={...blankScope,bookingId:booking.id}
  await b.api('contexts','POST',{scope,criteria},404)
  const ctx=await a.api('contexts','POST',{scope,criteria},201)
  const before=await other.booking.findUniqueOrThrow({where:{id:booking.id}})
  const inv=await inventory()
  const current=await a.submit('Trạng thái booking',{contextId:ctx.id})
  assert.equal(log[0].tool,'get_my_booking')
  assert.equal(current.response.evidence[0].excerpt,before.status)
  assert.equal(current.response.actions[0].resourceId,booking.id)
  for(const text of ['Tìm phòng','Báo giá phòng Gỗ','Đặt phòng Gỗ','Phòng Gỗ có bàn làm việc không?']){
   const r=(await a.submit(text,{contextId:ctx.id})).response
   assert.equal(r.status,'NEEDS_INPUT')
   assert.equal(log.length,0);assert.equal(r.roomCards.length,0);assert.equal(r.proposedPatch,null)
  }
  assert.deepEqual(await other.booking.findUniqueOrThrow({where:{id:booking.id}}),before)
  assert.equal(await other.quote.count(),1);assert.equal(await other.booking.count(),1)
  assert.deepEqual(await inventory(),inv)
 })
})
