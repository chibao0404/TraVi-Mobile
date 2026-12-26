import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {distance} from '../../dist/modules/catalog/geo.js'
import {schedule} from '../../dist/modules/trips/scheduler.js'

const min=s=>+s.slice(0,2)*60+ +s.slice(3),DAY=86400000
const near=(n,extra={})=>({id:String(n),name:'P'+n,address:'',description:null,tags:['NATURE'],latitude:11.94+n/1000,longitude:108.44,openRanges:[['08:00','18:00']],
  priceMinVnd:0,priceMaxVnd:0,checkedOn:null,sources:[],images:[],outdoor:true,visitMinutes:60,priority:3,...extra})
const hotel={latitude:11.94,longitude:108.44,checkIn:840,checkOut:720},trip={checkIn:'2027-01-12',checkOut:'2027-01-14',interests:[],pace:'NORMAL'}
const visits=days=>days.flatMap(d=>d.items).filter(i=>i.kind==='ATTRACTION')

test('scheduler keeps hours, order, weather and interests',()=>{
  const list=Array.from({length:12},(_,i)=>near(i+1)),plan=(q={},sights=list,rain=new Map())=>schedule({...trip,...q},sights,[near(90,{openRanges:[['06:00','22:00']]})],hotel,rain)
  assert.deepEqual(plan(),plan())
  assert.deepEqual(plan().map(d=>d.date),['2027-01-12','2027-01-13','2027-01-14'])
  assert.deepEqual(plan().map(d=>[d.items[0].kind,d.items.filter(i=>i.kind==='MEAL').length]),[['CHECK_IN',1],['ATTRACTION',2],['ATTRACTION',1]])
  assert.ok(visits(plan({pace:'RELAXED'})).length<visits(plan()).length&&visits(plan()).length<visits(plan({pace:'PACKED'})).length)
  // Rain moves indoor places first and marks outdoor ones.
  const mixed=[near(1),near(2),near(3,{outdoor:false}),near(4,{outdoor:false})],wet=new Map([['2027-01-12',80]])
  assert.ok(plan({},mixed,wet)[0].items.filter(i=>i.kind==='ATTRACTION').every(i=>['3','4'].includes(i.place.id)&&i.reasons.includes('INDOOR_RAIN')))
  assert.ok(visits(plan({interests:['NATURE']},[near(1,{priority:5})],wet))[0].notes.includes('RAIN'))
  // An ordinary outdoor place waits for the dry day.
  assert.ok(!plan({},[near(1)],wet)[0].items.some(i=>i.kind==='ATTRACTION')&&visits(plan({},[near(1)],wet)).length===1)
  // Interest beats a slightly more popular place.
  assert.equal(visits(plan({interests:['CULTURE']},[near(1,{priority:5}),near(2,{tags:['CULTURE']})]))[0].place.id,'2')
  // A lunch break is respected, unknown hours are flagged, night-only places are never guessed.
  const split=visits(plan({},[near(1,{openRanges:[['07:00','08:30'],['16:00','18:00']]})]))
  assert.equal(split.length,0,'no slot fits, so it is left out')
  assert.ok(visits(plan({},[near(1,{openRanges:null})]))[0].notes.includes('HOURS_UNKNOWN'))
  assert.equal(visits(plan({},[near(1,{openRanges:[['22:00','23:30']]})])).length,0)
  // Too far for its value.
  assert.equal(visits(plan({},[near(1,{latitude:12.6,priority:1})])).length,0)
  assert.equal(distance({latitude:null,longitude:null},near(1)),null)
  assert.ok(Math.abs(distance({latitude:11.94165,longitude:108.45449},{latitude:11.93616,longitude:108.4377})-2.7)<.3)
})
test('trip preview suggests, prices only the room and writes nothing',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40);await seedDemoPlaces(db,40)
  const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'GUEST'}})
  const guard=app.get(Identity),verify=guard.verify.bind(guard)
  t.mock.method(guard,'verify',h=>h==='me'?user:verify(h))
  const root=await app.getUrl()+'/api/v1/'
  const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*DAY)
  const dalat=await db.location.findFirstOrThrow({where:{label:'Đà Lạt'}})
  const body={locationId:dalat.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd:null,interests:['NATURE'],pace:'NORMAL',roomId:null,excludeIds:[]}
  const ask=async(change={},who='me')=>{
    const r=await fetch(root+'trips/preview',{method:'POST',headers:{'content-type':'application/json',...(who?{authorization:who}:{})},body:JSON.stringify({...body,...change})})
    return {status:r.status,...await r.json()}
  }
  const same=(value,name)=>assert.deepEqual(Object.keys(value).sort(),[...schemas[name].required].sort(),name)
  const {data:plan,status}=await ask()
  await t.test('contract, labels and times',async()=>{
    assert.equal(status,200);same(plan,'TripPlan')
    const rows=new Map((await db.attraction.findMany()).map(a=>[a.id,a])),seen=new Set()
    assert.equal(plan.days.length,3)
    for(const d of plan.days){
      same(d,'TripDay');let end=0
      for(const i of d.items){
        same(i,'TripItem');assert.ok(min(i.start)>=end+(i.travelMinutes??0)||i.kind==='CHECK_OUT'&&min(i.start)>=end,i.start+' '+d.date);end=min(i.end)
        // Only the hotel can be booked.
        assert.equal(i.bookable,i.kind==='CHECK_IN')
        if(!i.place)continue
        same(i.place,'TripPlace')
        if(i.kind!=='ATTRACTION')continue
        const row=rows.get(i.place.id);assert.ok(row&&!seen.has(row.id));seen.add(row.id)
        assert.equal(i.notes.includes('PRICE_UNKNOWN'),row.ticketMinVnd===null)
        if(row.openRanges)assert.ok(row.openRanges.some(([a,b])=>i.start>=a&&i.end<=b),row.name)
        else assert.ok(i.notes.includes('HOURS_UNKNOWN'))
      }
    }
    assert.ok(seen.size>=6);assert.equal(plan.weather.source,'FIXTURE')
  })
  await t.test('room price equals search and stays apart from estimates',async()=>{
    const q=new URLSearchParams({locationId:dalat.id,checkIn:body.checkIn,checkOut:body.checkOut,guests:'2',contextRevision:'1',limit:'20'})
    const found=(await (await fetch(root+'rooms?'+q)).json()).data.items.find(x=>x.room.id===plan.lodging.room.id)
    assert.equal(plan.costs.lodgingVnd,found.price.totalVnd)
    const paid=plan.days.flatMap(d=>d.items).flatMap(i=>i.place??[])
    assert.equal(plan.costs.extraMaxVnd,paid.reduce((n,p)=>n+(p.priceMaxVnd??0)*2,0))
    assert.equal(plan.costs.unknownPrices,paid.filter(p=>p.priceMinVnd===null).length)
  })
  await t.test('budget, chosen room, replaced place and no room',async()=>{
    assert.ok((await ask({budgetTotalVnd:100000})).data.warnings.includes('BUDGET_EXCEEDED'))
    const rich=(await ask({budgetTotalVnd:50000000})).data
    assert.ok(rich.costs.lodgingVnd>=plan.costs.lodgingVnd&&!rich.warnings.some(w=>w.startsWith('BUDGET')))
    const roomId=(await db.roomType.findFirstOrThrow({where:{hotel:{name:'Dalat Palace Heritage'}}})).id
    assert.equal((await ask({roomId})).data.lodging.room.id,roomId)
    assert.equal((await ask({roomId:randomUUID()})).error.code,'AVAILABILITY_CHANGED')
    const drop=plan.days[1].items.find(i=>i.kind==='ATTRACTION').place.id
    assert.ok(!JSON.stringify((await ask({excludeIds:[drop]})).data).includes(drop))
    const crowd=(await ask({guests:20})).data
    assert.equal(crowd.lodging,null);assert.ok(crowd.warnings.includes('NO_ROOM')&&crowd.days.every(d=>d.items.every(i=>!i.bookable)))
  })
  await t.test('denials',async()=>{
    assert.equal((await ask({},null)).status,401)
    for(const bad of [{checkIn:day(-2)},{checkOut:body.checkIn},{checkOut:day(12)},{guests:0},{pace:'FAST'},{interests:['NATURE','NATURE']},{interests:['BEACH']},{roomId:'x'},{extra:1},{budgetTotalVnd:-1}])
      assert.equal((await ask(bad)).status,400,JSON.stringify(bad))
    assert.equal((await ask({locationId:randomUUID()})).status,404)
    const other=await db.location.findFirstOrThrow({where:{label:'Đà Nẵng'}})
    assert.deepEqual([(await ask({locationId:other.id})).status,(await ask({locationId:other.id})).error.code],[422,'OUT_OF_SCOPE'])
  })
  await t.test('nothing is held or booked, edits survive a new seed, Hotel position is public and internal fields are not',async()=>{
    for(const table of ['booking','quote','stay','resultSet'])assert.equal(await db[table].count({where:{ownerId:user.id}}),0,table)
    assert.equal(await db.inventoryDay.count({where:{OR:[{held:{gt:0}},{confirmed:{gt:0}}]}}),0)
    const {attractions}=JSON.parse(readFileSync(new URL('../../../../packages/test-fixtures/data/Demo_Attractions.json',import.meta.url)))
    await db.attraction.update({where:{id:attractions[0].id},data:{visitMinutes:33}});await seedDemoPlaces(db,40)
    assert.equal((await db.attraction.findUniqueOrThrow({where:{id:attractions[0].id}})).visitMinutes,33)
    assert.equal(await db.attraction.count(),attractions.length)
    const hotelView=(await (await fetch(root+'hotels/'+plan.lodging.room.hotelId)).json()).data
    assert.ok(hotelView.name&&'latitude' in hotelView&&!('pointSource' in hotelView)&&!('bookingMode' in hotelView))
    await assert.rejects(db.attraction.update({where:{id:attractions[0].id},data:{ticketMinVnd:null}}))
  })
  if(process.env.SHOW_PLAN)for(const d of plan.days){console.log(d.date,d.rainProbabilityPct);for(const i of d.items)console.log('  ',i.start,i.end,i.kind,i.place?.name??'',i.travelMinutes+'p',i.distanceKm+'km',i.reasons.join(),i.notes.join())}
  if(process.env.SHOW_PLAN)console.log(plan.lodging.hotelName,plan.costs,plan.warnings)
})
