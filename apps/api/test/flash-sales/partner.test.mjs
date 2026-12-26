import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {consume} from '../../dist/modules/bookings/booking-jobs.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'

test('hotels post their own sales and photos come from the database',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  // 0 owns the hotel, 1 owns another hotel, 2 is an ordinary guest account, 3 is not registered.
  const users=await Promise.all(['REGISTERED','REGISTERED','REGISTERED','GUEST'].map(kind=>db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}})))
  const guard=app.get(Identity),verify=guard.verify.bind(guard)
  t.mock.method(guard,'verify',h=>users[h]??verify(h))
  const base=await app.getUrl()+'/api/v1/'
  const call=async(path,body,u=0,key=randomUUID())=>{
    const r=await fetch(base+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{...(u===null?{}:{authorization:String(u)}),'Content-Type':'application/json','Idempotency-Key':key}})
    return {status:r.status,...await r.json()}
  }
  const {checkIn,checkOut}=await seedCatalog(db)
  await seedDemoPlaces(db,40)
  const rooms=await db.roomType.findMany({where:{hotel:{locationId:draft.locationId},rateDay:{some:{}},policy:{cancelConfirmed:true}},orderBy:{id:'asc'}})
  const mine=rooms[0],other=rooms.find(r=>r.hotelId!==mine.hotelId)
  await db.hotelPartner.createMany({data:[{userId:users[0].id,hotelId:mine.hotelId},{userId:users[1].id,hotelId:other.hotelId}]})
  const at=h=>new Date(Date.now()+h*3600000).toISOString(),second=new Date(Date.parse(checkIn)+86400000).toISOString().slice(0,10)
  const sale=(extra={})=>({roomId:mine.id,startsAt:at(-1),endsAt:at(2),percentOff:30,quota:2,nights:[checkIn,second],...extra})
  const post=(extra,u,key)=>call('partner/flash-sales',sale(extra),u,key),count=()=>db.flashSale.count()
  const shown=async()=>(await call('flash-sales',undefined,2)).data.slots.flatMap(s=>s.items)

  await t.test('only a hotel partner gets in, and only for its own rooms',async()=>{
    for(const [u,status] of [[null,401],[2,403],[3,403],[1,404]])assert.equal((await post({},u)).status,status,String(u))
    assert.equal((await call('partner/rooms',undefined,2)).status,403)
    const list=(await call('partner/rooms')).data.items
    assert.ok(list.length&&list.every(r=>r.hotelId===mine.hotelId))
    assert.equal(await count(),0)
  })
  await t.test('bad sales are refused and nothing is written',async()=>{
    const bad=[{percentOff:90},{quota:0},{nights:[]},{nights:[checkIn,checkIn]},{nights:['2020-01-01']},{startsAt:at(3)},{endsAt:at(-.5)},{endsAt:at(30)},{startsAt:'tomorrow'},{extra:1}]
    for(const x of bad)assert.equal((await post(x)).status,400,JSON.stringify(x))
    const {capacity}=await db.inventoryDay.findFirstOrThrow({where:{roomId:mine.id,date:new Date(second)}})
    await db.inventoryDay.updateMany({where:{roomId:mine.id,date:new Date(second)},data:{held:capacity}})
    assert.equal((await post()).error.code,'AVAILABILITY_CHANGED')
    await db.inventoryDay.updateMany({where:{roomId:mine.id,date:new Date(second)},data:{held:0}})
    assert.equal(await count(),0)
  })
  let posted
  await t.test('a posted sale reaches the guest with the price the server works out',async()=>{
    // A row nobody submitted never shows.
    const stray=await db.flashSale.create({data:{id:randomUUID(),roomId:other.id,startsAt:new Date(at(-1)),endsAt:new Date(at(1)),percentOff:50,quota:1,
      stayFrom:new Date(checkIn),stayTo:new Date(checkOut),night:{create:[{date:new Date(checkIn)}]}}})
    assert.deepEqual(await shown(),[])
    await db.flashSaleNight.deleteMany({where:{saleId:stray.id}});await db.flashSale.delete({where:{id:stray.id}})
    const key=randomUUID(),body=sale()
    const [a,b]=await Promise.all([call('partner/flash-sales',body,0,key),call('partner/flash-sales',body,0,key)])
    assert.deepEqual([a.status,b.status,a.data.id===b.data.id,await count()],[201,201,true,1])
    posted=a.data
    assert.deepEqual(Object.keys(posted).sort(),[...schemas.PartnerSale.required].sort())
    assert.equal(posted.status,'RUNNING')
    const [item]=await shown()
    assert.equal(item.id,posted.id);assert.equal(item.nightlyFromVnd,Math.floor(item.originalNightlyVnd*.7));assert.equal(item.remaining,2)
    assert.equal((await db.flashSale.findUniqueOrThrow({where:{id:posted.id}})).submittedBy,users[0].id)
    assert.equal((await post({startsAt:at(1),endsAt:at(3)})).error.code,'SALE_OVERLAP')
  })
  const book=async()=>{
    const ctx=(await call('contexts',{criteria:{...draft,checkIn,checkOut,guests:1,budgetTotalVnd:null},scope:blankScope},2)).data
    const q=(await call('quotes',{contextId:ctx.id,contextRevision:1,roomId:mine.id,stayId:null,expectedStayRevision:null},2)).data
    return (await call('bookings',{quoteId:q.id,contextRevision:1,acceptedPolicyVersion:q.policy.version},2)).data
  }
  await t.test('withdrawing hides the sale but keeps the booking price',async()=>{
    const booking=await book()
    assert.equal(booking.price.flashSale.id,posted.id)
    assert.equal((await call('partner/flash-sales')).data.items[0].claimed,1)
    assert.equal((await call('partner/flash-sales/'+posted.id+'/withdraw',{},1)).status,404)
    const r=await call('partner/flash-sales/'+posted.id+'/withdraw',{})
    assert.deepEqual([r.status,r.data.status],[200,'WITHDRAWN'])
    assert.deepEqual(await shown(),[])
    assert.equal((await call('bookings/'+booking.id,undefined,2)).data.price.totalVnd,booking.price.totalVnd)
  })
  await t.test('each hotel decides how a new booking is answered',async()=>{
    for(const [bookingMode,status] of [['AUTO_CONFIRM','CONFIRMED'],['AUTO_REJECT','REJECTED']]){
      await db.hotel.update({where:{id:mine.hotelId},data:{bookingMode}})
      const {id}=await book(),event=await db.outbox.findFirstOrThrow({where:{aggregateId:id,eventType:'booking.created'}})
      await consume(db,{eventId:event.id,version:event.aggregateVersion})
      assert.equal((await db.booking.findUniqueOrThrow({where:{id}})).status,status)
    }
  })
  await t.test('photos and city covers are read through the database',async()=>{
    const cities=(await call('locations?limit=50',undefined,null)).data.items
    assert.ok(cities.length>1&&cities.every(x=>x.coverImageId))
    const {data}=await call('rooms/'+mine.id,undefined,null),[image]=data.images
    const load=path=>fetch(new URL(path,base))
    const ok=await load(image.url),bytes=Buffer.from(await ok.arrayBuffer())
    assert.equal(ok.status,200);assert.match(ok.headers.get('content-type'),/^image\/(webp|png)$/);assert.ok(bytes.length>1000)
    for(const model of ['roomImage','attractionImage','restaurantImage'])for(const {id} of await db[model].findMany({select:{id:true}}))
      assert.equal((await load('/api/v1/images/'+id)).status,200,model+id)
    assert.equal((await load('/api/v1/images/'+randomUUID())).status,404)
    assert.equal((await load('/api/v1/images/none')).status,400)
    // A key can never leave the photo folder, and a hidden photo is gone at once.
    for(const change of [{objectKey:'catalog/demo/../../../../.env'},{objectKey:'/etc/passwd'},{active:false}]){
      await db.roomImage.update({where:{id:image.id},data:change})
      assert.equal((await load(image.url)).status,404,JSON.stringify(change))
    }
  })
})
