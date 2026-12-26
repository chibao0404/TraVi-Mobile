import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {offlinePort,totals} from '../../evaluation/sl06.action-mock.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
const data=JSON.parse(readFileSync(new URL('../../evaluation/sl06.action-fixture.json',import.meta.url)))
const {fixtures,observed,pins}=data
const blank={...observed[4],action:'SEARCH_CURRENT',guestText:'',amountText:'',unitText:'',preferenceText:'',refText:''}
const search={...blank,...observed[0]},edit={...search,action:'PROPOSE_CHANGE',amountVnd:1500000,unit:'NIGHT',amountText:'một triệu rưỡi',unitText:'mỗi đêm'}
const answers=[search,search,{...edit,...observed[2],preferenceText:'invalid'},{...blank,...observed[3],refText:'hai phòng vừa rồi'},{...blank,...observed[4],refText:'React'}]
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
test('S15 action_v1 local fixture PostgreSQL and Auth emulator',async t=>{
 const url=new URL(process.env.DATABASE_URL)
 assert(url.hostname==='127.0.0.1'&&url.port!=='5432'&&/^\/action_[a-f0-9]+$/.test(url.pathname))
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
 const db=openDatabase(url.href),other=openDatabase(url.href)
 const app=await createApp(db)
 t.after(async()=>{await app.close();await db.$disconnect();await other.$disconnect()})
 const seed=await seedCatalog(db)
 const criteria={...draft,checkIn:fixtures[0].context.checkIn,checkOut:fixtures[0].context.checkOut,budgetTotalVnd:2000000}
 // Align a new synthetic catalog to the frozen journey dates without touching existing rows.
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
 const port=app.get(FixtureModel)
 let answer,final=totals,trace=[]
 port.semantic=offlinePort((stage,input)=>stage==='planner'?answer:final(input),e=>trace.push(e))
 async function setup(){
  const auth=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture',{method:'POST',headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}'})
  assert.equal(auth.status,200)
  const {idToken}=await auth.json()
  const api=async(path,method='GET',payload,status=200)=>{
   const res=await fetch(base+path,{method,body:JSON.stringify(payload),headers:{authorization:'Bearer '+idToken,'content-type':'application/json'}})
   const result=await res.json()
   assert.equal(res.status,status,path.split('/')[0]+' '+result.error?.code)
   return result.data
  }
  const ctx=await api('contexts','POST',{scope:blankScope,criteria},201),path='contexts/'+ctx.id
  const current=()=>other.searchContext.findUniqueOrThrow({where:{id:ctx.id}})
  const submit=async(text,x,params={})=>{
   trace=[];answer=typeof x==='string'?x:JSON.stringify(x)
   const body={turnId:randomUUID(),contextId:ctx.id,contextRevision:1,text,inputSource:'TEXT',resultSetId:null,analysisId:null,...params}
   await api(turn,'POST',body,202)
   for(let n=0;n<110;n++){
    const row=await api(turn+'/'+body.turnId)
    if(row.state!=='PROCESSING')return row
    await sleep(50)
   }
   throw Error('timeout')
  }
  return {ctx,api,current,submit,path}
 }
 const read=row=>{
  assert.equal(row.state,'COMPLETED')
  assert.equal(row.response.status,'ANSWER')
  assert.deepEqual(row.response.roomCards.map(c=>[c.room.name,c.price.totalVnd]),[['Phòng Sáng',1600000],['Phòng Gỗ',1800000]])
  assert.deepEqual(row.displayV1.criteria,criteria)
  assert(!row.response.proposedPatch&&!row.displayV1.resume)
 }
 const confirm=row=>{
  assert.equal(row.response.status,'NEEDS_INPUT')
  assert(row.displayV1.resume)
  assert.equal(row.displayV1.slots.amount,1500000)
  assert.equal(row.displayV1.slots.unit,'NIGHT')
  assert.match(row.response.summary,/3\.000\.000/)
 }
 const unchanged=async u=>{const c=await u.current();assert.equal(c.revision,1);assert.deepEqual(c.criteria,criteria)}
 const poc=async(u,i,parent)=>{
  const row=await u.submit(fixtures[i].text,answers[i],parent?{parentTurnId:parent.id}:{})
  console.log('WIRE POC0'+(i+1),JSON.stringify(trace))
  assert.equal(trace[0]?.hash,pins.wire['POC0'+(i+1)].sha256)
  await unchanged(u)
  return row
 }
 await t.test('POC01 POC04 linked real results POC02 POC05',async()=>{
  const u=await setup()
  const a=await poc(u,0);read(a)
  const cmp=await poc(u,3,a);read(cmp)
  assert.equal(cmp.response.evidence.filter(x=>x.kind==='POLICY').length,2)
  read(await poc(u,1))
  const sets=await other.resultSet.count()
  assert.equal((await poc(u,4)).response.status,'REFUSED')
  assert.equal(trace.length,1);assert.equal(await other.resultSet.count(),sets)
 })
 const patch=id=>({scope:blankScope,criteria:{...criteria,budgetTotalVnd:3000000,preferences:[{attribute:'desk',value:true,source:'FORM',analysisId:null}]},expectedRevision:1,source:'FORM',proposalId:null,budgetUnit:'NIGHT',continuationTurnId:id})
 await t.test('POC03 explicit ACK, replay refused, one continuation',async()=>{
  const u=await setup(),row=await poc(u,2);confirm(row)
  assert.deepEqual(row.displayV1.slots.preferences,['desk']);assert(!row.displayV1.slots.guests)
  assert.match(row.response.summary,/bàn làm việc/);assert.match(row.response.summary,/1\.500\.000.*× 2/)
  const b=patch(row.id)
  const ack=await u.api(u.path,'PATCH',b);assert.equal(ack.revision,2);assert.deepEqual(ack.criteria,b.criteria)
  await u.api(u.path,'PATCH',b,409)
  const query={expectedRevision:2,cursor:null,limit:20,continuationTurnId:row.id}
  const result=await u.api(u.path+'/search','POST',query)
  assert(result.items.length>=2);assert.deepEqual(result.criteria,b.criteria)
  await u.api(u.path+'/search','POST',query,409)
  assert.equal((await u.current()).revision,2);assert.equal(trace.length,1)
 })
 for(const amountText of ['1500000',''])await t.test('recovered POC03 '+(amountText?'normalized':'empty')+' ACK and continuation',async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,{...answers[2],amountText});await unchanged(u);confirm(row)
  assert.deepEqual(row.displayV1.slots.preferences,['desk']);assert(!row.displayV1.slots.guests)
  assert.match(row.response.summary,/bàn làm việc/);assert.match(row.response.summary,/1\.500\.000.*× 2/)
  const b=patch(row.id)
  const ack=await u.api(u.path,'PATCH',b);assert.equal(ack.revision,2);assert.deepEqual(ack.criteria,b.criteria)
  await u.api(u.path,'PATCH',b,409)
  const query={expectedRevision:2,cursor:null,limit:20,continuationTurnId:row.id}
  const result=await u.api(u.path+'/search','POST',query)
  assert(result.items.length>=2);assert.deepEqual(result.criteria,b.criteria)
  await u.api(u.path+'/search','POST',query,409)
  assert.equal((await u.current()).revision,2);assert.equal(trace.length,1)
 })
 for(const [id,text] of Object.entries(data.guards))await t.test(id,async()=>{
  const u=await setup(),row=await u.submit(text,id.startsWith('N')?edit:search)
  await unchanged(u)
  if(['S1','S2','S3'].includes(id))read(row)
  else if(id==='N4')confirm(row)
  else{
   assert.equal(row.response.status,'NEEDS_INPUT')
   assert(!row.displayV1?.slots?.amount&&!row.displayV1?.resume&&!row.response.roomCards.length)
   assert.equal(trace.length,1)
   if(id==='N2'||id==='N3'){
    const reply=await u.submit('Hai khách',search,{parentTurnId:row.id})
    assert(!reply.displayV1?.slots?.amount&&!reply.response.proposedPatch)
    await unchanged(u)
   }
  }
 })
 await t.test('decline closes confirmation',async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,answers[2])
  confirm(row);await u.api(turn+'/'+row.id,'DELETE')
  await u.api(u.path,'PATCH',patch(row.id),409)
  await unchanged(u)
 })
 await t.test('recovered decline closes confirmation',async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,{...answers[2],amountText:'1500000'})
  confirm(row);await u.api(turn+'/'+row.id,'DELETE')
  await u.api(u.path,'PATCH',patch(row.id),409)
  await unchanged(u)
 })
 await t.test('Composer invalid only: preserve catalog, no retry',async()=>{
  const u=await setup()
  try{final=()=>'{';const row=await u.submit(fixtures[0].text,search)
   read(row);assert(row.response.warnings.length);assert.equal(trace.length,2)
  }finally{final=totals}
 })
 await t.test('no provider-supplied schema switch or duplicate keys',async()=>{
  const u=await setup()
  for(const x of ['{"action":"REFUSE",'+JSON.stringify(search).slice(1),{version:'intent-v4',intent:'SEARCH'}]){
   const row=await u.submit('Tìm phòng',x)
   assert.equal(row.response.status,'DEGRADED');assert.equal(trace.length,1)
   assert.equal(await other.resultSet.count({where:{contextId:u.ctx.id}}),0)
  }
 })
 for(const mode of ['expiry','revision','cancel','membership'])await t.test('Composer error during '+mode,async()=>{
  const u=await setup()
  let changed=false
  try{
   final=async()=>{
    if(mode==='cancel'){
     const pending=await other.conversationTurn.findFirstOrThrow({where:{contextId:u.ctx.id}})
     await u.api(turn+'/'+pending.id,'DELETE')
    }else if(mode==='membership'){
     assert.equal((await other.resultSet.updateMany({where:{contextId:u.ctx.id},data:{expiresAt:new Date(0)}})).count,1)
    }else await other.searchContext.update({where:{id:u.ctx.id},data:mode==='revision'?{revision:2}:{expiresAt:new Date(0)}})
    changed=true
    return '{'
   }
   const row=await u.submit(fixtures[0].text,search)
   assert(changed);assert.equal(trace.length,2)
   assert(!row.response?.roomCards?.length)
   if(mode==='cancel')assert.equal(row.state,'CANCELLED')
   else if(mode!=='membership')assert.equal(row.state,'STALE')
  }finally{final=totals}
 })
 await t.test('stale confirmation cannot overwrite a later context revision',async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,answers[2])
  confirm(row)
  await u.api(u.path,'PATCH',{expectedRevision:1,scope:blankScope,criteria:{...criteria,guests:3},proposalId:null,source:'FORM'})
  await u.api(u.path,'PATCH',patch(row.id),409)
  const current=await u.current();assert.equal(current.revision,2)
 })
 await t.test('recovered stale confirmation cannot overwrite a later context revision',async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,{...answers[2],amountText:'1500000'})
  confirm(row)
  await u.api(u.path,'PATCH',{expectedRevision:1,scope:blankScope,criteria:{...criteria,guests:3},proposalId:null,source:'FORM'})
  await u.api(u.path,'PATCH',patch(row.id),409)
  const current=await u.current();assert.equal(current.revision,2)
 })
 for(const [id,text,change] of [
  ['F1','Ngân sách khoảng một triệu rưỡi mỗi đêm cho taxi',{}],
  ['F2-object','Ngân sách một triệu rưỡi cho tiền ăn',{unit:'NONE',unitText:''}],
  ['F2-limit','Tối thiểu một triệu rưỡi',{unit:'NONE',unitText:''}]
 ])await t.test(id+' cannot retain or apply an unsafe budget',async()=>{
  const u=await setup(),row=await u.submit(text,{...edit,...change})
  assert.equal(row.response.status,'NEEDS_INPUT')
  assert(!row.displayV1?.slots?.amount&&!row.displayV1?.resume&&!row.response.proposedPatch)
  await unchanged(u)
  await u.api(u.path,'PATCH',patch(row.id),409)
  await unchanged(u)
 })
 await t.test('partial amount stays a draft until explicit unit and confirmation',async()=>{
  const u=await setup()
  const row=await u.submit('Tăng ngân sách lên một triệu rưỡi',{...edit,unit:'NONE',unitText:''})
  assert.equal(row.response.status,'NEEDS_INPUT')
  assert.equal(row.displayV1.slots.amount,1500000)
  assert(!row.displayV1.slots.unit)
  assert.match(row.response.summary,/mỗi đêm hay toàn kỳ/)
  await unchanged(u)
  const body={...patch(row.id),criteria:{...criteria,budgetTotalVnd:3000000}}
  await u.api(u.path,'PATCH',{...body,budgetUnit:undefined},400)
  await unchanged(u)
  await u.api(u.path,'PATCH',body)
  assert.equal((await u.current()).revision,2)
 })
 await t.test('foreign parent, invisible set and unconfirmed clarification cannot be used',async()=>{
  const u=await setup(),v=await setup(),a=await u.submit(fixtures[0].text,search)
  read(a)
  for(const params of [{parentTurnId:a.id},{resultSetId:a.response.resultSetId}]){
   const row=await v.submit(fixtures[3].text,answers[3],params)
   assert(!row.response?.roomCards?.length);assert.equal(trace.length,0)
  }
  const q=await u.submit(data.guards.N2,edit)
  await u.api(u.path,'PATCH',{...patch(q.id),criteria,budgetUnit:undefined},409)
  await unchanged(u);await unchanged(v)
 })
 await t.test('Composer 503 only: safe catalog fallback without retry',async()=>{
  const u=await setup()
  try{
   final=()=>new Response('{}',{status:503})
   const row=await u.submit(fixtures[0].text,search)
   read(row);assert(row.response.warnings.length);assert.equal(trace.length,2)
   await unchanged(u)
  }finally{final=totals}
 })
 await t.test('S15 browse ID and actual chat parent must agree, even before Planner',async()=>{
  const u=await setup()
  const page=await u.api(u.path+'/search','POST',{expectedRevision:1,cursor:null,limit:20})
  const a=await u.submit(fixtures[0].text,search,{resultSetId:page.resultSetId})
  read(a)
  await other.resultSet.update({where:{id:page.resultSetId},data:{roomIds:[page.items[0].room.id]}})
  const result=await u.submit(fixtures[3].text,answers[3],{parentTurnId:a.id,resultSetId:page.resultSetId})
  assert(!result.response?.roomCards?.length);assert.equal(trace.length,0)
  await unchanged(u)
 })
 const recovery={...answers[2],action:'SEARCH_CURRENT',preferenceText:'bàn làm việc'}
 for(const guests of [0,2])await t.test('E01 E02 E03 E04 E06 E09 recovery guests '+guests,async()=>{
  const u=await setup(),before=await other.resultSet.count()
  const row=await u.submit(fixtures[2].text,{...recovery,guests})
  await unchanged(u);assert.equal(trace.length,1);assert.equal(trace[0].hash,pins.wire.POC03.sha256)
  assert.equal(await other.resultSet.count(),before);confirm(row)
  assert.match(row.response.summary,/1\.500\.000.*× 2.*3\.000\.000/);assert.match(row.response.summary,/bàn làm việc/)
  assert.deepEqual(row.displayV1.slots.preferences,['desk']);assert(!row.displayV1.slots.guests)
  const b=patch(row.id),ack=await u.api(u.path,'PATCH',b)
  assert.equal(ack.revision,2);assert.deepEqual(ack.criteria,b.criteria);assert.deepEqual(ack.criteria.mandatory,[])
  await u.api(u.path,'PATCH',b,409)
  const query={expectedRevision:2,cursor:null,limit:20,continuationTurnId:row.id}
  const page=await u.api(u.path+'/search','POST',query)
  assert.deepEqual(page.criteria,b.criteria);assert.equal(page.contextRevision,2);assert(page.items.length>=2)
  await u.api(u.path+'/search','POST',query,409)
  assert.equal((await u.current()).revision,2);assert.equal(trace.length,1)
  console.log('E_ACK',JSON.stringify({before:1,after:ack.revision,replay:409,continuation:page.contextRevision,stages:trace.length}))
 })
 for(const mode of ['stale','decline','expired','invalid'])await t.test('E04 E05 E07 E10 '+mode,async()=>{
  const u=await setup(),row=await u.submit(fixtures[2].text,mode==='invalid'?{...recovery,amountVnd:1000000}:recovery)
  await unchanged(u);assert.equal(trace.length,1)
  if(mode==='invalid')assert(!row.displayV1?.slots&&!row.displayV1?.resume)
  else confirm(row)
  if(mode==='stale')await u.api(u.path,'PATCH',{expectedRevision:1,scope:blankScope,criteria:{...criteria,guests:3},proposalId:null,source:'FORM'})
  if(mode==='decline')await u.api(turn+'/'+row.id,'DELETE')
  if(mode==='expired')await other.conversationTurn.update({where:{id:row.id},data:{expiresAt:new Date(0)}})
  await u.api(u.path,'PATCH',patch(row.id),409)
  if(mode==='stale')assert.deepEqual((await u.current()).criteria,{...criteria,guests:3})
  else await unchanged(u)
 })

 await t.test('E05 cancellation while recovery Planner is in flight',async()=>{
  const u=await setup(),originalPort=port.semantic
  let cancelled=false
  try{
   port.semantic=offlinePort(async stage=>{
    assert.equal(stage,'planner')
    const pending=await other.conversationTurn.findFirstOrThrow({where:{contextId:u.ctx.id}})
    await u.api(turn+'/'+pending.id,'DELETE')
    cancelled=true
    return JSON.stringify(recovery)
   },e=>trace.push(e))
   const row=await u.submit(fixtures[2].text,recovery)
   assert(cancelled);assert.equal(row.state,'CANCELLED');assert.equal(trace.length,1)
   assert(!row.displayV1?.resume)
   await u.api(u.path,'PATCH',patch(row.id),409)
   await unchanged(u)
  }finally{port.semantic=originalPort}
 })

 await t.test('no quote, booking, inventory effects',async()=>{
  assert.equal(await other.quote.count(),0);assert.equal(await other.booking.count(),0);assert.deepEqual(await inventory(),original)
 })
})
