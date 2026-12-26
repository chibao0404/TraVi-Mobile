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
import {applyPrices} from '../../dist/modules/pricing/pricing.service.js'

test('nightly prices follow weekday, holiday and sale rules in the database',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'GUEST'}})
  const guard=app.get(Identity),verify=guard.verify.bind(guard)
  t.mock.method(guard,'verify',h=>h==='me'?user:verify(h))
  const call=async(path,who='me')=>{
    const r=await fetch(await app.getUrl()+'/api/v1/'+path,{headers:who?{authorization:who}:{}})
    return {status:r.status,...await r.json()}
  }
  await seedCatalog(db);await seedDemoPlaces(db,75);await seedFlashSales(db,2)
  const now=new Date(),sale=await db.flashSale.findFirstOrThrow({where:{startsAt:{lte:now},endsAt:{gt:now}},include:{night:true}})
  const {roomId}=sale,iso=d=>d.toISOString().slice(0,10),month=iso(sale.stayFrom).slice(0,7),path='rooms/'+roomId+'/calendar?month='+month
  const {baseVnd,weekdayPercent}=await db.roomPricing.findUniqueOrThrow({where:{roomId}})
  const priced=percent=>Math.round(Number(baseVnd)*(100+percent)/100/10000)*10000
  await t.test('every day shows its own price and only listed nights are on sale',async()=>{
    const {status,data}=await call(path)
    assert.equal(status,200)
    const same=(value,name)=>assert.deepEqual(Object.keys(value).sort(),[...schemas[name].required].sort())
    same(data,'PriceCalendar')
    assert.ok(data.days.length>=28)
    assert.equal(data.percentOff,sale.percentOff)
    const holidays=new Map((await db.holiday.findMany()).map(h=>[iso(h.date),h])),nights=new Set(sale.night.map(n=>iso(n.date)))
    for(const d of data.days){
      same(d,'CalendarDay')
      const h=holidays.get(d.date),dow=new Date(d.date).getUTCDay(),full=priced(Math.max(weekdayPercent[dow],h?.surchargePercent??-90))
      assert.equal(d.originalVnd,full,d.date)
      assert.equal(d.flash,nights.has(d.date))
      assert.equal(d.totalVnd,d.flash?Math.floor(full*(100-sale.percentOff)/100):full)
      assert.equal(d.kind,h?'HOLIDAY':[0,5,6].includes(dow)?'WEEKEND':'WEEKDAY')
      assert.equal(d.holiday,h?.name??null)
      if(h)assert.equal(d.flash,false)
    }
    assert.ok(data.days.some(d=>d.flash)&&data.days.some(d=>!d.flash))
    assert.ok(new Set(data.days.map(d=>d.originalVnd)).size>=5)
  })
  await t.test('a rule edited in the database changes prices and versions once',async()=>{
    const at=new Date(sale.night[0].date),where={roomId_date:{roomId,date:at}},before=await db.rateDay.findUniqueOrThrow({where})
    assert.equal(await applyPrices(db,75),0)
    await db.holiday.create({data:{date:at,name:'Ngày hội mẫu',surchargePercent:100}})
    assert.ok(await applyPrices(db,75)>0)
    const after=await db.rateDay.findUniqueOrThrow({where})
    assert.equal(Number(after.baseVnd),priced(100));assert.equal(after.version,before.version+1)
    assert.equal(await applyPrices(db,75),0)
    // Running the sample seed again keeps edited rules.
    await seedDemoPlaces(db,75)
    assert.equal(Number((await db.rateDay.findUniqueOrThrow({where})).baseVnd),priced(100))
  })
  await t.test('bad input, missing room and missing session are refused',async()=>{
    assert.equal((await call(path,null)).status,401)
    for(const bad of ['?month=2027-13','?month=x','','?month=2027-01&x=1'])assert.equal((await call('rooms/'+roomId+'/calendar'+bad)).status,400,bad)
    assert.equal((await call('rooms/'+randomUUID()+'/calendar?month='+month)).status,404)
  })
})
