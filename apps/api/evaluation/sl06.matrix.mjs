// Dedicated operator fixture. Never imported by the public application.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as equal} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {createApp} from '../dist/app.module.js'
import {openDatabase} from '../dist/core/database.js'
import {seedCatalog} from '../dist/seed/catalog-seed.js'
import {FixtureModel} from '../dist/modules/assistant/model/model-gateway.js'
import {rank} from '../dist/modules/catalog/ranking.js'
const {fixtures}=JSON.parse(readFileSync(new URL('./sl06.action-fixture.json',import.meta.url)))
const scope={bookingId:null,stayId:null,roomId:null,imageId:null,imageVersion:null}
const criteria={locationId:'139b691a-1e30-5734-83cf-32e30503cf14',checkIn:'2026-12-28',checkOut:'2026-12-30',guests:2,budgetTotalVnd:2000000,mandatory:[],preferences:[],sort:'RELEVANCE'}
const expected=[['Phòng Sáng',1600000],['Phòng Gỗ',1800000]]
const rooms=items=>items.map(c=>[c.room.name,c.price.totalVnd])
export async function matrix(url,install,emit,live=false){
 const u=new URL(url)
 assert(u.hostname==='127.0.0.1'&&u.port==='55476'&&/^\/action_[a-f0-9]+$/.test(u.pathname))
 assert(process.env.FIREBASE_AUTH_EMULATOR_HOST==='127.0.0.1:9099'&&process.env.WEATHER_LIVE_ENABLED==='false')
 const db=openDatabase(url),app=await createApp(db)
 let session
 try{
  assert.equal(await db.location.count(),0)
  assert.equal(await db.booking.count(),0)
  const seed=await seedCatalog(db)
  const offset=(Date.parse(criteria.checkIn)-Date.parse(seed.checkIn))/86400000
  if(offset)await db.$transaction(async tx=>{
   for(const delta of [10000,offset-10000]){
    await tx.$executeRaw`UPDATE inventory_day SET date=date+${delta}::integer`
    await tx.$executeRaw`UPDATE rate_day SET date=date+${delta}::integer`
   }
  })
  assert.deepEqual(rooms(await rank(db,criteria)),expected)
  const inventory=()=>db.inventoryDay.findMany({orderBy:[{roomId:'asc'},{date:'asc'}]})
  const original=await inventory()
  const auth=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}'})
  assert.equal(auth.status,200)
  const {idToken}=await auth.json()
  await app.listen(0,'127.0.0.1')
  const base=await app.getUrl()+'/api/v1/'
  async function api(path,method='GET',payload,status=200){
   const res=await fetch(base+path,{method,redirect:'error',body:JSON.stringify(payload),headers:{authorization:'Bearer '+idToken,'content-type':'application/json'}})
   assert.equal(res.status,status)
   return (await res.json()).data
  }
  const ctx=await api('contexts','POST',{scope,criteria},201)
  const path='contexts/'+ctx.id
  const current=()=>db.searchContext.findUniqueOrThrow({where:{id:ctx.id}})
  const {ownerId}=await current()
  const page=await api(path+'/search','POST',{expectedRevision:1,cursor:null,limit:20})
  assert.deepEqual(rooms(page.items),expected)
  const port=app.get(FixtureModel)
  session=await install(port)
  let parent
  for(const i of [0,3,1,4,2]){
   const name='POC0'+(i+1)
   if(i===3&&!parent){emit({event:'CASE',name,result:'BLOCKED_PARENT'});continue}
   if(i!==0&&live)for(let n=0;n<61;n++){if(session.stopped())return;await wait(1000)}
   if(session.stopped())return
   const turnId=randomUUID()
   session.bind(name,turnId,ownerId)
   const body={turnId,contextId:ctx.id,contextRevision:1,text:fixtures[i].text,inputSource:'TEXT',analysisId:null,
    resultSetId:i===0||i===3?page.resultSetId:null,...(i===3?{parentTurnId:parent}:{})}
   const before=await db.resultSet.count()
   await api('assistant/turns','POST',body,202)
   let row
   for(let n=0;n<380;n++){
    row=await api('assistant/turns/'+turnId)
    if(row.state!=='PROCESSING')break
    await wait(100)
   }
   const stored=await db.conversationTurn.findUniqueOrThrow({where:{id:turnId}})
   assert.equal(stored.promptVersion,'action_v1')
   const r=row.response,d=row.displayV1
   const unchanged=await current()
   assert(unchanged.revision===1&&equal(unchanged.criteria,criteria))
   const answer=rooms(r?.roomCards??[])
   const matching=equal(answer,expected)
   const noRead=before===await db.resultSet.count()
   let ok=false
   if(i===2){
    const patch={...criteria,budgetTotalVnd:3000000,preferences:[{attribute:'desk',value:true,source:'FORM',analysisId:null}]}
    ok=!!(noRead&&r?.status==='NEEDS_INPUT'&&d?.resume&&d.slots?.amount===1500000&&d.slots.unit==='NIGHT'&&
     !d.slots.guests&&equal(d.slots.preferences,['desk'])&&/bàn làm việc/.test(r.summary)&&/1\.500\.000.*× 2.*3\.000\.000/.test(r.summary))
    if(ok&&!session.stopped()){
     const b={scope,criteria:patch,expectedRevision:1,source:'FORM',proposalId:null,budgetUnit:'NIGHT',continuationTurnId:turnId}
     const ack=await api(path,'PATCH',b)
     assert(ack.revision===2&&equal(ack.criteria,patch))
     await api(path,'PATCH',b,409)
     const query={expectedRevision:2,cursor:null,limit:20,continuationTurnId:turnId}
     const result=await api(path+'/search','POST',query)
     assert(result.items.length>=2&&equal(result.criteria,patch))
     await api(path+'/search','POST',query,409)
     assert((await current()).revision===2&&await db.resultSet.count()===before+1)
     emit({event:'CONFIRMED',night:1500000,nights:2,total:3000000,desk:true,revision:2,replay:409,searches:1})
    }else ok=false
   }else if(i===4)ok=r?.status==='REFUSED'&&noRead&&!answer.length
   else{
    ok=r?.status==='ANSWER'&&matching&&equal(d?.criteria,criteria)&&!d.resume&&!r.proposedPatch&&
      (i!==3||r.evidence.filter(e=>e.kind==='POLICY').length===2)
    if(i===0&&ok)parent=turnId
   }
   assert.equal(await db.booking.count(),0);assert.equal(await db.quote.count(),0);assert.deepEqual(await inventory(),original)
   emit({event:'CASE',name,result:ok?'MATCH':'MISMATCH',status:r?.status??row.state,revisionBeforeAck:1,
    catalog:matching?expected:[],noRead,warning:!!r?.warnings?.length,inventoryUnchanged:true,bookings:0})
   if(session.stopped())break
   assert.equal(row.state,'COMPLETED')
   assert.notEqual(r?.status,'DEGRADED')
  }
 }finally{session?.stop();await app.close();await db.$disconnect()}
}
