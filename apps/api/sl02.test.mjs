import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp,openDatabase} from './dist/app.js'
import {identityProviders} from './dist/identity.js'
import {draft,blankScope} from '../mobile/src/sl01/session.ts'

test('SL02 isolated HTTP and PostgreSQL',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'GUEST'}})
  const other={...user,id:randomUUID()}
  t.mock.method(app.get(identityProviders[0]),'verify',h=>h==='other'?other:user)
  async function call(path,body,method=body?'POST':'GET',authorization='fixture'){
    const r=await fetch(await app.getUrl()+'/api/v1/'+path,{method,headers:{'Content-Type':'application/json',authorization},body:JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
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
  const {seedCatalog}=await import('./dist/catalog-seed.js')
  const {checkIn,checkOut}=await seedCatalog(db)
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
  await t.test('missing rate, sold out, frozen page',async()=>{
    const page=await find({limit:1})
    await db.rateDay.deleteMany({where:{roomId:a.room.id,date:new Date(checkIn)}})
    await db.inventoryDay.updateMany({where:{roomId:b.room.id},data:{held:1,capacity:1}})
    assert.equal((await find({})).data.items.length,0)
    assert.equal((await find({cursor:page.data.nextCursor})).data.items[0].room.id,a.room.id)
  })
})
