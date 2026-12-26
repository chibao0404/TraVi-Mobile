import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'

test('SL02 isolated HTTP and PostgreSQL',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'GUEST'}})
  const other={...user,id:randomUUID()}
  t.mock.method(app.get(Identity),'verify',h=>h==='other'?other:user)
  async function call(path,body,method=body?'POST':'GET',authorization='fixture',requestKey='fixture-stay-key-0001'){
    const r=await fetch(await app.getUrl()+'/api/v1/'+path,{method,headers:{'Content-Type':'application/json',authorization,'Idempotency-Key':requestKey},body:JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const {seedCatalog}=await import('../../dist/seed/catalog-seed.js')
  const {checkIn,checkOut}=await seedCatalog(db)
  const payload={criteria:draft,scope:blankScope}
  const created=await call('contexts',payload)
  const path='contexts/'+created.data.id
  const patch={...payload,source:'FORM',proposalId:null,expectedRevision:1}
  await t.test('no-op preserves revision and timestamp',async()=>{
    assert.deepEqual((await call(path,patch,'PATCH')).data,created.data)
  })
  await t.test('two real changes race under CAS',async()=>{
    const writes=await Promise.all([3,4].map(guests=>call(path,{...patch,criteria:{...draft,guests}},'PATCH')))
    assert.deepEqual(writes.map(r=>r.status).sort(),[200,409])
  })
  console.log('SL02 demo dates',checkIn,checkOut)
  const query={locationId:draft.locationId,guests:'2',checkIn,checkOut,budgetTotalVnd:'2000000',contextRevision:'1'}
  const find=changes=>call('rooms?'+new URLSearchParams({...query,...changes}))
  await t.test('invalid requests never write result sets',async()=>{
    for(const changes of [{guests:0},{checkOut:checkIn},{checkIn:'2090-02-30'},{budgetTotalVnd:-1},{limit:21},{mandatory:'invalid'}]){
      const r=await find(changes)
      assert.equal(r.status,400)
      assert.ok(r.error.fieldErrors.length)
    }
    assert.equal(await db.resultSet.count(),0)
  })
  const result=await find({})
  assert.equal(result.status,200)
  const [b,a]=result.data.items
  await t.test('oracle, catalog, image, policy and unknown',async()=>{
    assert.deepEqual(result.data.items.map(x=>[x.room.name,x.price.totalVnd]),[['Phòng Sáng',1600000],['Phòng Gỗ',1800000]])
    for(const x of [a,b]){
      const r=(await call('rooms/'+x.room.id)).data
      assert.equal(r.images[0].roomId,r.id)
      assert.equal(r.policy.version,1)
      assert.equal(r.description,null)
      assert.ok((await call('hotels/'+r.hotelId)).data.roomIds.includes(r.id))
      assert.equal(x.price.nights.length,2)
    }
    assert.equal((await call('rooms/'+randomUUID())).status,404)
    assert.equal((await find({guests:1,budgetTotalVnd:3000000})).data.items.length,4)
  })
  await t.test('ranking after hard filters, no relaxation',async()=>{
    const r=(await find({preferences:'desk'})).data.items
    assert.deepEqual(r[0].matched,['desk'])
    assert.deepEqual(r[1].unknown,['desk'])
    assert.equal((await find({mandatory:'desk'})).data.items.length,1)
    assert.equal((await find({mandatory:'large_window'})).data.items.length,0)
    assert.equal((await find({budgetTotalVnd:1})).data.items.length,0)
    assert.equal((await find({preferences:'desk',sort:'PRICE_ASC'})).data.items[0].room.id,b.room.id)
  })
  await t.test('revision guard, scoped cursor and expiry',async()=>{
    const criteria={...draft,checkIn,checkOut,budgetTotalVnd:2000000}
    const ctx=(await call('contexts',{...payload,criteria})).data
    const route='contexts/'+ctx.id+'/search'
    const body={expectedRevision:1,cursor:null,limit:1}
    assert.equal((await call(route,body,'POST','other')).status,404)
    const first=await call(route,body)
    assert.equal(first.status,200)
    const cursor=first.data.nextCursor
    assert.ok(cursor)
    assert.equal((await call(route,{...body,cursor})).data.items[0].room.id,a.room.id)
    assert.notEqual((await find({cursor})).status,200)
    await call('contexts/'+ctx.id,{...patch,criteria:{...criteria,guests:1}},'PATCH')
    assert.equal((await call(route,{...body,cursor})).status,409)
    const page=await find({limit:1})
    await db.resultSet.update({where:{id:page.data.resultSetId},data:{expiresAt:new Date(0)}})
    assert.equal((await find({cursor:page.data.nextCursor})).error.code,'RESULT_SET_EXPIRED')
  })
  await t.test('SL03 registered snapshot, replay, owner, CAS and soft deletion',async()=>{
    const criteria={...draft,checkIn,checkOut,budgetTotalVnd:2000000}
    const ctx=(await call('contexts',{...payload,criteria})).data
    const page=(await call('contexts/'+ctx.id+'/search',{expectedRevision:1,cursor:null,limit:3})).data
    const body={contextId:ctx.id,contextRevision:1,resultSetId:page.resultSetId,candidateRoomIds:[page.items[0].room.id],label:'Kỳ nghỉ'}
    assert.equal((await call('stays',body)).status,403)
    user.kind=other.kind='REGISTERED'
    assert.equal((await call('stays',{...body,candidateRoomIds:[]})).status,400)
    const inventory=()=>db.inventoryDay.findMany({orderBy:[{roomId:'asc'},{date:'asc'}]})
    const before=await inventory()
    const all={...criteria,budgetTotalVnd:null}
    const wide=(await call('contexts',{...payload,criteria:all})).data
    const results=async()=> (await call('contexts/'+wide.id+'/search',{expectedRevision:1,cursor:null,limit:20})).data
    const full=await results()
    const candidates=full.items.slice(0,3).map(item=>item.room.id)
    assert.equal(candidates.length,3)
    const input={...body,contextId:wide.id,resultSetId:full.resultSetId,candidateRoomIds:candidates}
    const create=value=>call('stays',value,'POST','fixture',randomUUID())
    const stranger=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}})
    const another=await results()
    await db.resultSet.update({where:{id:another.resultSetId},data:{ownerId:stranger.id}})
    assert.equal((await create({...input,resultSetId:another.resultSetId})).status,409)
    const stale=await results()
    await db.resultSet.update({where:{id:stale.resultSetId},data:{expiresAt:new Date(0)}})
    assert.equal((await create({...input,resultSetId:stale.resultSetId})).status,409)
    for(const count of [2,3]){
      const data={...input,candidateRoomIds:candidates.slice(0,count)}
      const row=(await create(data)).data
      assert.deepEqual(row.candidateRoomIds,data.candidateRoomIds)
      const path='stays/'+row.id
      assert.deepEqual((await call(path,{...data,expectedRevision:1},'PATCH')).data,row)
      const race=await Promise.all(['one','two'].map(label=>call(path,{...data,label,expectedRevision:1},'PATCH')))
      assert.deepEqual(race.map(x=>x.status).sort(),[200,409])
      assert.equal((await call(path)).data.revision,2)
      assert.equal((await call(path,{expectedRevision:2},'DELETE','fixture',randomUUID())).status,200)
    }
    assert.deepEqual(await inventory(),before)
    const saved=await call('stays',body)
    assert.equal(saved.status,201)
    const route='stays/'+saved.data.id
    assert.deepEqual((await call('stays',body)).data,saved.data)
    assert.equal((await call('stays',{...body,label:'new'})).status,409)
    assert.equal((await call(route,undefined,'GET','other')).status,404)
    assert.deepEqual((await call(route,{...body,expectedRevision:1},'PATCH')).data,saved.data)
    await call('contexts/'+ctx.id,{...patch,criteria:{...criteria,budgetTotalVnd:3000000}},'PATCH')
    const update={...body,contextRevision:2,expectedRevision:1,resultSetId:null}
    assert.equal((await call(route,update,'PATCH')).data.candidatesNeedRefresh,true)
    assert.equal((await call(route,update,'PATCH')).status,409)
    const stayId=saved.data.id,ownerId=user.id,roomId=body.candidateRoomIds[0]
    const watch=await db.weatherWatch.create({data:{id:randomUUID(),ownerId,lineageId:randomUUID(),targetType:'STAY',
      stayId,targetRevision:2,optIn:true,state:'ACTIVE',ruleVersion:'fixture',lastEvaluation:'NONE'}})
    // Historical booking is deliberately absent from the latest-link column.
    const room=await db.roomType.findUniqueOrThrow({where:{id:roomId}})
    const terms={ownerId,stayId,roomId,checkIn:new Date(checkIn),checkOut:new Date(checkOut),guests:2,
      totalVnd:1n,criteriaSnapshot:criteria,policySnapshot:{}}
    const quote=await db.quote.create({data:{...terms,id:randomUUID(),contextRevision:2,stayRevision:2,
      roomVersion:room.version,policyId:room.policyId,policyVersion:room.policyVersion,issuedAt:new Date(),expiresAt:new Date(Date.now()+30000)}})
    const booking=await db.booking.create({data:{...terms,id:randomUUID(),quoteId:quote.id,priceSnapshot:{},status:'CANCELLED'}})
    assert.equal((await call(route,{expectedRevision:2},'DELETE')).error.code,'STAY_HAS_BOOKING')
    assert.equal((await db.weatherWatch.findUniqueOrThrow({where:{id:watch.id}})).state,'ACTIVE')
    assert.deepEqual(await db.booking.findUnique({where:{id:booking.id}}),booking)
    // Unlink only the synthetic history to test the independent deletion transaction.
    const history=await db.booking.update({where:{id:booking.id},data:{stayId:null}})
    const forecastId=randomUUID(),installationId=randomUUID()
    await db.forecastSnapshot.create({data:{id:forecastId,locationId:criteria.locationId,source:'FIXTURE',
      fetchedAt:new Date(),timezone:'Asia/Ho_Chi_Minh',days:[],expiresAt:new Date(Date.now()+60000)}})
    await db.deviceBinding.create({data:{installationId,ownerId,bindingVersion:1,expoPushToken:randomUUID(),
      detachTokenHash:randomUUID(),platform:'ANDROID',permission:'GRANTED',appBuild:'test',projectId:randomUUID(),leaseExpiresAt:new Date()}})
    async function event(state){
      const item=await db.notification.create({data:{id:randomUUID(),ownerId,watchId:watch.id,watchRevision:1,
        targetRevision:2,targetType:'STAY',targetId:stayId,forecastId,fingerprint:randomUUID(),affectedDates:[],
        title:'test',body:'test',actions:[]}})
      await db.deliveryAttempt.create({data:{id:randomUUID(),installationId,eventId:item.id,bindingVersion:1,state}})
      return item
    }
    const pending=await event('READY'),sent=await event('DELIVERED_TO_PROVIDER')
    const inbox=id=>db.notification.findUniqueOrThrow({where:{id}})
    const delivery=eventId=>db.deliveryAttempt.findFirstOrThrow({where:{eventId}})
    const collision=await db.outbox.create({data:{id:randomUUID(),aggregateId:stayId,aggregateVersion:3,eventType:'STAY_DELETED',payload:{}}})
    assert.ok((await call(route,{expectedRevision:2},'DELETE')).status>=500)
    assert.equal((await call(route)).data.revision,2)
    assert.equal((await db.weatherWatch.findUniqueOrThrow({where:{id:watch.id}})).state,'ACTIVE')
    assert.equal((await delivery(pending.id)).state,'READY')
    assert.deepEqual(await inbox(pending.id),pending)
    await db.outbox.delete({where:{id:collision.id}})
    assert.equal((await call(route,{expectedRevision:2},'DELETE')).data.ok,true)
    assert.equal((await delivery(pending.id)).state,'SUPPRESSED')
    assert.ok((await inbox(pending.id)).suppressedAt)
    assert.deepEqual(await inbox(sent.id),sent)
    assert.equal((await delivery(sent.id)).state,'DELIVERED_TO_PROVIDER')
    assert.deepEqual(await db.booking.findUnique({where:{id:history.id}}),history)
    assert.deepEqual(await inventory(),before)
    assert.equal((await db.weatherWatch.findUniqueOrThrow({where:{id:watch.id}})).state,'STOPPED')
    assert.equal((await call(route,{expectedRevision:2},'DELETE')).data.ok,true)
    assert.equal((await call('stays',body)).status,404)
    assert.equal((await call(route)).status,404)
    assert.equal((await call('stays')).data.items.length,0)
    assert.ok(await db.outbox.count({where:{aggregateId:saved.data.id}}))
    user.kind=other.kind='GUEST'
  })
  await t.test('missing rate, sold out, frozen page',async()=>{
    const page=await find({limit:1})
    await db.rateDay.deleteMany({where:{roomId:a.room.id,date:new Date(checkIn)}})
    await db.inventoryDay.updateMany({where:{roomId:b.room.id},data:{held:1,capacity:1}})
    assert.equal((await find({})).data.items.length,0)
    assert.equal((await find({cursor:page.data.nextCursor})).data.items[0].room.id,a.room.id)
  })
})
