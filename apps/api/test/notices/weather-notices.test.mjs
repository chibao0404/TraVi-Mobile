import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {matches,schemas} from '../../dist/core/contract.js'
import {openDatabase} from '../../dist/core/database.js'
import {noticeFeed} from '../../dist/modules/notices/notices.service.js'
import {level,weatherNotices} from '../../dist/modules/notices/weather-notices.js'
import {openMeteo} from '../../dist/modules/weather/weather.adapters.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {seedCityGuides} from '../../dist/seed/demo-guides.js'

const DAY=86400000,at=s=>new Date(s+'+07:00'),date=s=>new Date(s+'T00:00:00Z')
const fair={weatherCode:1,rainProbabilityPct:10,temperatureMinC:20,temperatureMaxC:28,gustKmh:20,rainMm:0}
const days=(from,change={})=>Array.from({length:16},(_,i)=>{const d=new Date(Date.parse(from)+i*DAY).toISOString().slice(0,10);return {date:d,...fair,...change[d]}})

test('levels follow the Vietnamese wind and rain scales',()=>{
  const of=x=>level({date:'2027-03-01',...fair,...x})
  assert.equal(of({}),null);assert.equal(of({rainProbabilityPct:90,rainMm:3,weatherCode:61}),null)
  assert.equal(of({gustKmh:50}),'WEATHER');assert.equal(of({rainMm:50}),'WEATHER');assert.equal(of({weatherCode:95,rainProbabilityPct:60}),'WEATHER')
  assert.equal(of({gustKmh:62}),'SEVERE');assert.equal(of({rainMm:100}),'SEVERE');assert.equal(of({gustKmh:undefined,rainMm:undefined}),null)
})
test('wind and rain amounts are read when present and never cost the forecast',async()=>{
  const base={timezone:'Asia/Ho_Chi_Minh',daily_units:{time:'iso8601',weather_code:'wmo code',precipitation_probability_max:'%',temperature_2m_min:'°C',temperature_2m_max:'°C',wind_gusts_10m_max:'km/h',precipitation_sum:'mm'},
    daily:{time:['2027-03-01'],weather_code:[95],precipitation_probability_max:[80],temperature_2m_min:[20],temperature_2m_max:[25],wind_gusts_10m_max:[70.2],precipitation_sum:[120]}}
  const city={latitude:16,longitude:108,timezone:'Asia/Ho_Chi_Minh'},read=x=>openMeteo(async()=>Response.json(x),true).read(city,new Date())
  assert.deepEqual((await read(base)).map(d=>[d.gustKmh,d.rainMm]),[[70.2,120]])
  const {wind_gusts_10m_max:_,...daily}=base.daily
  assert.deepEqual((await read({...base,daily})).map(d=>[d.weatherCode,d.gustKmh,d.rainMm]),[[95,undefined,120]])
})
test('weather notices come from stored forecasts, bookings and places',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href);t.after(()=>db.$disconnect())
  await seedCatalog(db);await seedDemoPlaces(db,40);await seedCityGuides(db)
  const city=await db.location.findFirstOrThrow({where:{label:'Đà Nẵng'}}),room=await db.roomType.findFirstOrThrow({where:{hotel:{locationId:city.id}}})
  const owner=async()=>(await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}})).id
  const [guest,looker,idle]=[await owner(),await owner(),await owner()],now=at('2027-03-01T05:00:00')
  const forecast=(rows,fetchedAt,source='OPEN_METEO')=>db.forecastSnapshot.create({data:{id:randomUUID(),locationId:city.id,source,timezone:city.timezone,days:rows,fetchedAt,expiresAt:new Date(+fetchedAt+3600000)}})
  const policy={cancelPending:true,cancelConfirmed:true,cancelBeforeLocalTime:'00:00'}
  const quote=await db.quote.findFirst()
  assert.equal(quote,null)
  const book=async(checkIn,checkOut)=>{
    const context=await db.searchContext.create({data:{id:randomUUID(),ownerId:guest,criteria:{},scope:{},updatedAt:at('2026-01-01T00:00:00'),expiresAt:at('2027-06-01T00:00:00')}})
    const q=await db.quote.create({data:{id:randomUUID(),ownerId:guest,contextId:context.id,contextRevision:1,roomId:room.id,roomVersion:room.version,checkIn:date(checkIn),checkOut:date(checkOut),guests:2,criteriaSnapshot:{},policyId:room.policyId,policyVersion:room.policyVersion,policySnapshot:policy,totalVnd:1n,issuedAt:now,expiresAt:new Date(+now+600000)}})
    return db.booking.create({data:{id:randomUUID(),ownerId:guest,quoteId:q.id,roomId:room.id,checkIn:date(checkIn),checkOut:date(checkOut),guests:2,status:'CONFIRMED',criteriaSnapshot:{},priceSnapshot:{},policySnapshot:policy,totalVnd:1n}})
  }
  const booking=await book('2027-03-03','2027-03-05')
  await db.searchContext.create({data:{id:randomUUID(),ownerId:looker,criteria:{locationId:city.id},scope:{},updatedAt:now,expiresAt:at('2027-06-01T00:00:00')}})
  const feed=(id,time)=>db.$transaction(tx=>noticeFeed(tx,id,time)),alerts=()=>db.notification.findMany({where:{targetId:booking.id,suppressedAt:null}})

  await t.test('no real forecast, no notice',async()=>{
    await forecast(days('2027-03-01',{'2027-03-04':{gustKmh:90}}),now,'FIXTURE')
    await forecast(days('2027-03-01',{'2027-03-04':{gustKmh:90}}),new Date(+now-7*3600000))
    await weatherNotices(db,now)
    assert.equal(await db.notification.count(),0)
  })
  await t.test('a daily notice is prepared for 7:00, follows newer forecasts, then stays as sent',async()=>{
    await forecast(days('2027-03-01'),now)
    await weatherNotices(db,now);await weatherNotices(db,now)
    const early=await feed(guest,now)
    assert(matches(schemas.NoticeFeed,early),JSON.stringify(early))
    assert.equal(early.upcoming.length,5);assert.equal(early.upcoming[0].at,at('2027-03-01T07:00:00').toISOString())
    assert.equal(early.upcoming[0].title,'Còn 2 ngày nữa bạn đến Đà Nẵng');assert.match(early.upcoming[0].body,/^Dự báo ngày 03\/03: có mây, 20–28°C, khả năng mưa 10%\. Gợi ý ngoài trời: /)
    assert.equal(early.upcoming[2].title,'Thời tiết Đà Nẵng hôm nay')
    assert(!early.items.some(x=>x.kind==='DAILY_WEATHER'))
    assert.equal((await feed(looker,now)).upcoming[0].title,'Thời tiết Đà Nẵng hôm nay')
    assert.equal((await feed(idle,now)).upcoming.length,0)
    const wet=new Date(+now+60000)
    await forecast(days('2027-03-01',{'2027-03-01':{rainProbabilityPct:80,weatherCode:61}}),wet)
    await weatherNotices(db,wet)
    const body=(await feed(looker,wet)).upcoming[0].body
    assert.match(body,/khả năng mưa 80%\. Gợi ý trong nhà: /)
    const sent=at('2027-03-01T07:05:00')
    await forecast(days('2027-03-01'),sent);await weatherNotices(db,sent)
    const row=(await feed(looker,sent)).items.find(x=>x.kind==='DAILY_WEATHER')
    assert.equal(row.weather.date,'2027-03-01');assert.match(row.weather.locationId,/^[0-9a-f-]{36}$/)
    assert.equal(row.body,body);assert.equal(row.at,at('2027-03-01T07:00:00').toISOString())
    const picked=(await db.notification.findFirstOrThrow({where:{ownerId:looker,deliverAt:new Date(row.at)}})).actions
    for(const p of picked)assert.equal((await db.attraction.findUniqueOrThrow({where:{id:p.id}})).outdoor,false)
  })
  await t.test('bad weather warns once with indoor places, danger adds what the policy allows',async()=>{
    const bad=at('2027-03-01T09:00:00')
    await forecast(days('2027-03-01',{'2027-03-04':{rainMm:60,rainProbabilityPct:90,weatherCode:65},'2027-03-09':{gustKmh:90}}),bad)
    await weatherNotices(db,bad);await weatherNotices(db,new Date(+bad+600000))
    let [row,...more]=await alerts()
    assert.equal(more.length,0);assert.equal(row.kind,'WEATHER');assert.deepEqual(row.affectedDates,['2027-03-04'])
    assert.match(row.body,/^04\/03: mưa to, .*lượng mưa khoảng 60 mm\. Thay thế trong nhà: /)
    const storm=at('2027-03-01T10:00:00')
    await forecast(days('2027-03-01',{'2027-03-04':{gustKmh:75,rainMm:120,rainProbabilityPct:95,weatherCode:95}}),storm)
    await weatherNotices(db,storm);[row,...more]=await alerts()
    assert.equal(more.length,0);assert.equal(row.kind,'SEVERE');assert.match(row.body,/gió giật tới 75 km\/h\..*bạn hủy được trước ngày nhận phòng 03\/03/)
    const seen=(await feed(guest,storm)).items.find(x=>x.kind==='SEVERE_WEATHER')
    assert.equal(seen.bookingId,booking.id);assert.equal(seen.weather,null);assert(!(await feed(looker,storm)).items.some(x=>x.bookingId))
  })
  await t.test('a better forecast or an ended booking removes the warning',async()=>{
    const calm=at('2027-03-01T11:00:00')
    await forecast(days('2027-03-01'),calm);await weatherNotices(db,calm)
    assert.equal((await alerts()).length,0)
    const again=at('2027-03-02T12:00:00')
    await forecast(days('2027-03-02',{'2027-03-04':{gustKmh:80}}),again);await weatherNotices(db,again)
    assert.equal((await alerts()).length,1)
    await db.booking.update({where:{id:booking.id},data:{status:'CANCELLED'}})
    assert(!(await feed(guest,again)).items.some(x=>x.kind==='SEVERE_WEATHER'))
  })
})
