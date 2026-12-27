import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'

test('home feed is private, personal and honest about activity',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const [ann,bo]=await Promise.all([1,2].map(()=>db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED',email:null}})))
  const guard=app.get(Identity),verify=guard.verify.bind(guard)
  t.mock.method(guard,'verify',h=>h==='ann'?ann:h==='bo'?bo:verify(h))
  const home=async(who,path='')=>{
    const r=await fetch(await app.getUrl()+'/api/v1/home'+path,{headers:who?{authorization:who}:{}})
    return {status:r.status,...await r.json()}
  }
  const danang=await db.location.findFirstOrThrow({where:{label:'Đà Nẵng'}})
  const search=(owner,criteria)=>db.resultSet.create({data:{id:randomUUID(),ownerId:owner.id,contextRevision:1,fingerprint:'fixture',roomIds:[],
    expiresAt:new Date(),criteria:{...draft,checkIn:'2027-01-12',checkOut:'2027-01-14',guests:2,...criteria}}})
  await t.test('no session is refused',async()=>assert.equal((await home()).status,401))
  await t.test('new user gets one hotel per destination and no invented hot list',async()=>{
    const {status,data}=await home('ann')
    assert.equal(status,200)
    const keys=(value,name)=>assert.deepEqual(Object.keys(value).sort(),[...schemas[name].required].sort())
    keys(data,'HomeFeed')
    for(const item of [...data.recommended,...data.hot]){keys(item,'HomeItem');keys(item.room,'Room')}
    assert.equal(data.personalized,false)
    assert.equal(data.recommended.length,8)
    const shown=data.recommended.filter(x=>x.cover)
    assert.ok(shown.length)
    for(const x of shown)assert.ok(x.cover.alt.startsWith(x.hotelName+' · '),x.hotelName)
    assert.equal(new Set(data.recommended.map(x=>x.location.id)).size,8)
    assert.deepEqual(data.hot,[])
    assert.deepEqual((await home('ann')).data.recommended.map(x=>x.room.id),data.recommended.map(x=>x.room.id))
  })
  await t.test('searches personalize only their owner',async()=>{
    await search(ann,{locationId:danang.id,budgetTotalVnd:6000000,mandatory:['desk']})
    const {data}=await home('ann')
    assert.equal(data.personalized,true)
    assert.equal(data.recommended.filter(x=>x.location.id===danang.id).length,5)
    const [first]=data.recommended
    assert.equal(first.location.id,danang.id)
    assert.deepEqual(first.matched,['desk'])
    assert.ok(first.nightlyFromVnd<=3000000&&first.reasons.includes('BUDGET')&&first.room.capacity>=2)
    assert.equal((await home('bo')).data.personalized,false)
  })
  await t.test('real saves lead the hot list, old or deleted ones do not',async()=>{
    const room=await db.roomType.findFirstOrThrow({where:{hotel:{locationId:danang.id}},include:{hotel:true}})
    const stay=await db.stay.create({data:{id:randomUUID(),ownerId:bo.id,label:'x',criteria:{},stayCandidate:{create:{roomId:room.id,position:1}}}})
    const lead=async()=>(await home('ann')).data.hot[0]
    assert.deepEqual([(await lead()).room.hotelId,(await lead()).weeklySaves],[room.hotelId,1])
    assert.ok((await home('bo')).data.recommended.some(x=>x.room.hotelId===room.hotelId&&x.reasons.includes('SAVED')))
    assert.ok(!JSON.stringify((await home('ann')).data).includes(bo.id))
    await db.$executeRaw`UPDATE stay SET updated_at=now()-interval '8 days' WHERE id=${stay.id}::uuid`
    assert.equal(await lead(),undefined)
  })
  await t.test('scrolling shows every hotel once, in one order, and only to its owner',async()=>{
    const first=(await home('ann')).data,pages=[first.recommended],more=(cursor,who='ann')=>home(who,'/suggestions?cursor='+cursor)
    assert.equal((await more(first.nextCursor,'bo')).error.code,'RESULT_SET_EXPIRED')
    assert.equal((await home(null,'/suggestions?cursor='+first.nextCursor)).status,401)
    for(const bad of ['','x','1.2'])assert.equal((await more(bad)).status,400)
    const again=[await more(first.nextCursor),await more(first.nextCursor)].map(r=>r.data.items.map(x=>x.room.id))
    assert.deepEqual(again[0],again[1])
    // A search in between changes the ranking of the next visit, not the list being read.
    await search(ann,{locationId:(await db.location.findFirstOrThrow({where:{label:'Hội An'}})).id})
    // A room that sells out while the guest scrolls is left out.
    const gone=again[0][0]
    const kept=await db.inventoryDay.findMany({where:{roomId:gone}})
    await db.inventoryDay.updateMany({where:{roomId:gone},data:{capacity:0}})
    let cursor=first.nextCursor
    while(cursor){
      const {data}=await more(cursor)
      assert.deepEqual(Object.keys(data).sort(),[...schemas.HomePage.required].sort());assert.ok(data.items.length<=8)
      for(const item of data.items)assert.deepEqual(Object.keys(item).sort(),[...schemas.HomeItem.required].sort())
      pages.push(data.items);cursor=data.nextCursor
    }
    const seen=pages.flat().map(x=>x.room.hotelId),hotels=await db.hotel.count({where:{roomType:{some:{active:true,roomImage:{some:{active:true}},rateDay:{some:{}}}}}})
    assert.equal(new Set(seen).size,seen.length)
    assert.equal(seen.length,hotels-1)
    assert.ok(!pages.flat().some(x=>x.room.id===gone))
    await db.inventoryDay.updateMany({where:{roomId:gone},data:{capacity:kept[0].capacity}})
  })
  await t.test('a sold out room is never suggested',async()=>{
    const {room}=(await home('ann')).data.recommended[0]
    await db.inventoryDay.updateMany({where:{roomId:room.id},data:{capacity:0}})
    const {data}=await home('ann')
    assert.ok([...data.recommended,...data.hot].every(x=>x.room.id!==room.id))
  })
})
