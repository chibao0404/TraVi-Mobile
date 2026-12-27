import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openDatabase} from '../../dist/core/database.js'
import {clock} from '../../dist/core/transaction.js'
import {bookingView} from '../../dist/modules/bookings/booking.view.js'

test('server time is exact when PostgreSQL itself runs on +7',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const setup=openDatabase(url.href)
  await setup.$executeRawUnsafe(`ALTER DATABASE ie307_sl00_test SET timezone='Asia/Bangkok'`)
  await setup.$disconnect()
  const db=openDatabase(url.href)
  t.after(()=>db.$disconnect())
  await t.test('raw and Prisma reads agree with the real clock',async()=>{
    assert.ok(Math.abs(+await clock(db)-Date.now())<5000)
    const at=new Date('2027-01-11T13:00:00.000Z'),id=randomUUID()
    await db.appUser.create({data:{id,firebaseUid:id,kind:'GUEST',createdAt:at}})
    assert.equal((await db.appUser.findUniqueOrThrow({where:{id}})).createdAt.toISOString(),at.toISOString())
    const [{same}]=await db.$queryRaw`SELECT created_at=timestamptz '2027-01-11 20:00:00+07' AS same FROM app_user WHERE id=${id}::uuid`
    assert.equal(same,true)
  })
})
test('cancellation closes at midnight +7 on the arrival date',()=>{
  const at=new Date(),row={id:'x',status:'CONFIRMED',checkIn:new Date('2027-01-12'),checkOut:new Date('2027-01-13'),pendingExpiresAt:null,createdAt:at,updatedAt:at,
    policySnapshot:{cancelConfirmed:true},roomType:{name:'Room',capacity:2,roomImage:[],hotel:{name:'Hotel',checkInTime:new Date('1970-01-01T14:00:00Z'),checkOutTime:new Date('1970-01-01T12:00:00Z'),location:{timezone:'Asia/Bangkok'}}}}
  const allowed=now=>bookingView(row,new Date(now)).cancelAllowed
  assert.equal(allowed('2027-01-11T20:00:00+07:00'),true)
  assert.equal(allowed('2027-01-11T23:59:59+07:00'),true)
  assert.equal(allowed('2027-01-12T00:00:00+07:00'),false)
})
