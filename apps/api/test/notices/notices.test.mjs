import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {matches,schemas} from '../../dist/core/contract.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {noticeFeed} from '../../dist/modules/notices/notices.service.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'

const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*86400000)
test('notices come from the guest own bookings and are read once',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()+'/api/v1/'
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(who,path,method='GET',body)=>{
    const r=await fetch(root+path,{method,headers:{'content-type':'application/json','Idempotency-Key':randomUUID(),authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  for(const who of ['a','b'])users[who]={...await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}}),expiresAt:Date.now()+3600000}
  const city=await db.location.findFirstOrThrow({where:{label:'TP. Hồ Chí Minh'}})
  const scope={stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null}
  const criteria={sort:'RELEVANCE',locationId:city.id,checkIn:day(2),checkOut:day(4),guests:2,budgetTotalVnd:null,mandatory:[],preferences:[]}
  const ctx=(await call('a','contexts','POST',{scope,criteria})).data
  const page=(await call('a','contexts/'+ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data
  const quote=await call('a','quotes','POST',{contextId:ctx.id,contextRevision:1,roomId:page.items[0].room.id,stayId:null,expectedStayRevision:null})
  assert.equal(quote.status,201,JSON.stringify(quote))
  const made=await call('a','bookings','POST',{quoteId:quote.data.id,contextRevision:1,acceptedPolicyVersion:quote.data.policy.version})
  assert(made.status<300,JSON.stringify(made))
  const id=made.data.id
  await t.test('a booking and its coming arrival are listed for the owner only',async()=>{
    const {data}=await call('a','notices')
    assert(matches(schemas.NoticeFeed,data),JSON.stringify(data))
    const own=data.items.filter(x=>x.bookingId===id)
    assert(own.some(x=>x.kind==='BOOKING'&&x.unread&&x.body.includes(page.items[0].hotelName)))
    const status=(await db.booking.findUniqueOrThrow({where:{id}})).status
    assert.equal(own.some(x=>x.kind==='TRIP'&&x.title==='Còn 2 ngày nữa là nhận phòng'),status==='CONFIRMED')
    assert(!(await call('b','notices')).data.items.some(x=>x.bookingId))
    assert.equal((await call('nobody','notices')).status,401)
  })
  await t.test('seen clears the count, never moves back and is stored per guest',async()=>{
    const {data}=await call('a','notices'),until=data.items[0].at
    const after=await call('a','notices/seen','POST',{until})
    assert.equal(after.status,200);assert.equal(after.data.unread,0);assert.equal(after.data.items.length,data.items.length)
    assert.equal((await call('a','notices/seen','POST',{until:'2020-01-01T00:00:00.000Z'})).data.unread,0)
    await call('a','notices/seen','POST',{until:'2090-01-01T00:00:00.000Z'})
    assert((await db.appUser.findUniqueOrThrow({where:{id:users.a.id}})).noticesSeenAt<=new Date())
    assert.equal((await db.appUser.findUniqueOrThrow({where:{id:users.b.id}})).noticesSeenAt,null)
    for(const body of [{},{until:'x'},{until,extra:1}])assert.equal((await call('a','notices/seen','POST',body)).status,400)
  })
  await t.test('a change after that is unread again',async()=>{
    await db.booking.update({where:{id},data:{status:'CANCELLED',pendingExpiresAt:null,version:{increment:1},updatedAt:new Date(Date.now()+1000)}})
    const feed=await db.$transaction(tx=>noticeFeed(tx,users.a.id,new Date(Date.now()+2000)))
    assert(feed.unread>=1);assert.equal(feed.items.find(x=>x.bookingId===id).title,'Đã hủy đặt phòng')
    assert(!feed.items.some(x=>x.kind==='TRIP'))
  })
})
