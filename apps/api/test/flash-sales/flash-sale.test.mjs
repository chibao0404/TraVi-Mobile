import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {seedFlashSales} from '../../dist/seed/demo-sales.js'
import {transaction} from '../../dist/core/transaction.js'
import {transition} from '../../dist/modules/bookings/booking-lifecycle.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'

test('flash sale pricing, places and booking',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const users=await Promise.all([0,1].map(()=>db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}})))
  const guard=app.get(Identity),verify=guard.verify.bind(guard)
  t.mock.method(guard,'verify',h=>users[h]??verify(h))
  const call=async(path,body,u=0)=>{
    const r=await fetch(await app.getUrl()+'/api/v1/'+path,{method:body?'POST':'GET',body:JSON.stringify(body),
      headers:{...(u===null?{}:{authorization:String(u)}),'Content-Type':'application/json','Idempotency-Key':randomUUID()}})
    return {status:r.status,...await r.json()}
  }
  const {checkIn,checkOut}=await seedCatalog(db)
  const criteria={...draft,checkIn,checkOut,guests:1,budgetTotalVnd:null}
  const contexts=await Promise.all([0,1].map(async u=>(await call('contexts',{criteria,scope:blankScope},u)).data))
  const {id:roomId}=await db.roomType.findFirstOrThrow({where:{hotel:{locationId:draft.locationId},policy:{cancelConfirmed:true}}})
  const hour=3600000,sale=await db.flashSale.create({data:{id:randomUUID(),roomId,startsAt:new Date(Date.now()-hour),endsAt:new Date(Date.now()+hour),
    percentOff:30,stayFrom:new Date(checkIn),stayTo:new Date(checkOut),quota:1,submittedBy:users[0].id}})
  const allNights=[checkIn,new Date(Date.parse(checkIn)+86400000).toISOString().slice(0,10)]
  const cover=async(dates=allNights)=>{await db.flashSaleNight.deleteMany({where:{saleId:sale.id}});await db.flashSaleNight.createMany({data:dates.map(d=>({saleId:sale.id,date:new Date(d)}))})}
  await cover()
  const set=data=>db.flashSale.update({where:{id:sale.id},data})
  const claimed=async()=>(await db.flashSale.findUniqueOrThrow({where:{id:sale.id}})).claimed
  const search=async u=>{
    const q={locationId:draft.locationId,checkIn,checkOut,guests:'1',contextRevision:'1'}
    const r=u===undefined?await call('rooms?'+new URLSearchParams(q),undefined,null):
      await call('contexts/'+contexts[u].id+'/search',{expectedRevision:1,limit:20,cursor:null},u)
    assert.equal(r.status<300,true,JSON.stringify(r))
    return r.data.items.find(x=>x.room.id===roomId).price
  }
  const quote=async(u=0)=>(await call('quotes',{contextId:contexts[u].id,contextRevision:1,roomId,stayId:null,expectedStayRevision:null},u)).data
  const book=(q,u=0)=>call('bookings',{quoteId:q.id,contextRevision:1,acceptedPolicyVersion:q.policy.version},u)
  const cancel=(b,u=0)=>call('bookings/'+b.id+'/cancel',{expectedVersion:b.version,reason:null},u)
  const held=async()=>(await db.inventoryDay.findMany({where:{roomId}})).map(d=>d.held+d.confirmed)
  await set({active:false})
  const plain=await search(),full=plain.totalVnd
  await set({active:true})

  await t.test('search and quote show the same reduced price with its original',async()=>{
    for(const price of [await search(),await search(0),(await quote()).price]){
      assert.equal(price.totalVnd,full*.7)
      assert.equal(price.nights.reduce((n,d)=>n+d.totalVnd,0),price.totalVnd)
      assert.deepEqual(price.flashSale,{id:sale.id,percentOff:30,endsAt:sale.endsAt.toISOString(),originalTotalVnd:full,
        nights:plain.nights.map(n=>({date:n.date,originalTotalVnd:n.totalVnd}))})
    }
    assert.equal(await claimed(),0)
  })
  await t.test('a hotel found by name tells its running sale, and lists the reduced room first',async()=>{
    const {hotel}=await db.roomType.findUniqueOrThrow({where:{id:roomId},include:{hotel:true}})
    await db.hotel.update({where:{id:hotel.id},data:{latitude:hotel.latitude??11.94,longitude:hotel.longitude??108.44}})
    const found=async()=>(await call('places?q='+encodeURIComponent(hotel.name),undefined,null)).data.items.find(x=>x.id===hotel.id)
    assert.deepEqual((await found()).sale,{roomId,roomName:(await db.roomType.findUniqueOrThrow({where:{id:roomId}})).name,percentOff:30,from:checkIn,to:checkOut,endsAt:sale.endsAt.toISOString()})
    const {rooms}=(await call('contexts/'+contexts[0].id+'/hotels/'+hotel.id+'/rooms',undefined,0)).data
    assert.equal(rooms[0].room.id,roomId)
    for(const off of [{active:false},{claimed:1},{endsAt:new Date(Date.now()-1000)}]){
      await set(off);assert.equal((await found()).sale,undefined);await set({active:true,claimed:0,endsAt:sale.endsAt})
    }
  })
  await t.test('outside the window or stay dates the normal price applies',async()=>{
    const cases=[{startsAt:new Date(Date.now()+hour/2)},{endsAt:new Date(Date.now()-hour/2)},{active:false},{claimed:1}]
    for(const change of cases){
      await set(change)
      const price=await search()
      assert.equal(price.totalVnd,full,JSON.stringify(change));assert.equal(price.flashSale,undefined)
      const {id,submittedBy:_,createdAt:_c,...original}=sale
      await set(original)
    }
  })
  await t.test('only the listed nights are reduced, from search to booking',async()=>{
    await cover([allNights[1]])
    const q=await quote(),[a,b]=plain.nights.map(n=>n.totalVnd)
    assert.deepEqual(q.price.nights.map(n=>n.totalVnd),[a,b*.7])
    assert.deepEqual(q.price.flashSale.nights,[{date:allNights[1],originalTotalVnd:b}])
    const booked=await book(q)
    assert.equal(booked.status,201);assert.equal(booked.data.price.totalVnd,a+b*.7)
    assert.equal((await cancel(booked.data)).status,200)
    await cover([])
    assert.equal((await search()).flashSale,undefined)
    await cover()
  })
  await t.test('two accounts race for the last place, only one gets it and no room stays held',async()=>{
    const offers=await Promise.all([quote(0),quote(1)])
    const results=await Promise.all(offers.map((q,u)=>book(q,u)))
    assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
    assert.equal(results.find(r=>r.status===409).error.code,'QUOTE_CHANGED')
    assert.equal(await claimed(),1)
    assert.ok((await held()).every(n=>n===1))
    const u=results.findIndex(r=>r.status===201),b=results[u].data
    assert.equal(b.price.totalVnd,full*.7);assert.equal(b.price.flashSale.id,sale.id)
    assert.equal((await quote(1-u)).price.totalVnd,full)
    assert.equal((await cancel(b,u)).status,200)
    assert.equal(await claimed(),0)
    assert.ok((await held()).every(n=>n===0))
  })
  await t.test('one account cannot take two places',async()=>{
    await set({quota:3})
    const [a,b]=[await quote(),await quote()]
    const first=await book(a)
    assert.equal(first.status,201)
    assert.equal((await book(b)).error.code,'QUOTE_CHANGED')
    assert.equal((await search(0)).totalVnd,full)
    assert.equal((await search(1)).totalVnd,full*.7)
    await transaction(db,tx=>transition(tx,first.data.id,1,'AUTO_CONFIRM'))
    assert.equal(await claimed(),1)
    assert.equal((await cancel({id:first.data.id,version:2})).status,200)
    assert.equal(await claimed(),0)
  })
  await t.test('a quote keeps its price after the window closes, but not after the sale is withdrawn',async()=>{
    const [a,b]=[await quote(0),await quote(1)]
    await set({endsAt:new Date(Date.now()-1000)})
    const kept=await book(a)
    assert.equal(kept.status,201);assert.equal(kept.data.price.totalVnd,full*.7)
    await transaction(db,tx=>transition(tx,kept.data.id,1,'AUTO_REJECT'))
    assert.equal(await claimed(),0)
    await set({active:false})
    assert.equal((await book(b,1)).error.code,'QUOTE_CHANGED')
    assert.ok((await held()).every(n=>n===0))
  })
  await t.test('sample slots are complete, repeatable and listed in order',async()=>{
    await seedDemoPlaces(db,70)
    // Five rooms per window. Windows of today that already ended are not posted.
    const added=(await seedFlashSales(db,3)).added
    assert.ok(added>=65&&added<=90,String(added))
    assert.ok(!await db.flashSale.count({where:{submittedBy:null}}))
    await db.flashSale.updateMany({where:{id:{not:sale.id}},data:{claimed:1}})
    assert.equal((await seedFlashSales(db,3)).added,0)
    for(const x of await db.flashSale.findMany({where:{id:{not:sale.id}}})){
      // The +7 sale day decides the month. Nights stay inside the next calendar month, never the sale day.
      const day=new Date(+x.startsAt+7*hour),month=n=>Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+n,1)
      assert.ok(+x.stayFrom>=month(1)&&+x.stayTo<=month(2)&&x.stayFrom<x.stayTo)
    }
    assert.equal((await call('flash-sales',undefined,null)).status,401)
    const {status,data}=await call('flash-sales')
    assert.equal(status,200)
    const keys=(value,name)=>assert.deepEqual(Object.keys(value).sort(),[...schemas[name].required].sort())
    keys(data,'FlashSaleFeed')
    assert.equal(data.slots.length,4)
    const now=Date.parse(data.serverTime)
    assert.ok(Date.parse(data.slots[0].startsAt)<=now&&now<Date.parse(data.slots[0].endsAt))
    data.slots.forEach((slot,i)=>{
      keys(slot,'FlashSaleSlot')
      if(i)assert.equal(slot.startsAt,data.slots[i-1].endsAt)
      assert.equal(slot.items.length,5)
      for(const x of slot.items){
        keys(x,'FlashSaleItem')
        assert.ok(x.nights.length>3&&x.nights.length<28&&x.nights.every(d=>d>=x.stayFrom&&d<x.stayTo),x.nights.length)
        assert.equal(x.nightlyFromVnd,Math.floor(x.originalNightlyVnd*(100-x.percentOff)/100))
        assert.equal(x.remaining,x.quota-1)
      }
    })
  })
})
