import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {fixture,openMeteo,range,smokeAdapter} from '../../dist/modules/weather/weather.adapters.js'
import {WeatherService} from '../../dist/modules/weather/weather.service.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'

const locationId=draft.locationId,timezone='Asia/Ho_Chi_Minh'
const q={locationId,checkIn:'2026-12-20',checkOut:'2026-12-22',contextRevision:'4'}
test('calendar is inclusive, date-only, leap safe and capped',()=>{
  assert.equal(range('2024-02-28','2024-03-01')[1],'2024-02-29')
  assert.equal(range('2024-01-01','2025-01-01').length,367)
  for(const start of ['2026-02-29','2026-12-22','2026-12-23','2024-01-01','2026-1-1'])assert.throws(()=>range(start,q.checkOut))
  assert.deepEqual(range(null,q.checkOut),[])
  assert.throws(()=>smokeAdapter())
})
const payload=()=>({timezone,generationtime_ms:42,daily_units:{time:'iso8601',weather_code:'wmo code',
  precipitation_probability_max:'%',temperature_2m_min:'°C',temperature_2m_max:'°C'},
  daily:{time:[q.checkOut,q.checkIn,'2026-12-21'],weather_code:[null,61,null],
  precipitation_probability_max:[0,80,null],temperature_2m_min:[null,12,null],temperature_2m_max:[null,24,null]}})
test('bounded Open-Meteo mapping, gap and real zero, invalid responses fail closed',async()=>{
  const loc={latitude:11.9,longitude:108.4,timezone}
  const read=data=>openMeteo(async(url,opts)=>{
    const u=new URL(url)
    assert.equal(u.origin+u.pathname,'https://api.open-meteo.com/v1/forecast')
    assert.equal(opts.redirect,'error')
    assert.deepEqual(Object.fromEntries(u.searchParams),{latitude:'11.9',longitude:'108.4',timezone,
      daily:'weather_code,precipitation_probability_max,temperature_2m_min,temperature_2m_max',temperature_unit:'celsius',forecast_days:'16'})
    return Response.json(data)
  }).read(loc)
  const days=await read(payload())
  assert.deepEqual(days.map(d=>d.rainProbabilityPct),[80,0])
  for(const corrupt of [p=>p.timezone='UTC',p=>p.daily_units.temperature_2m_max='°F',
    p=>p.daily.time[0]=q.checkIn,p=>p.daily.weather_code.pop(),p=>p.daily.time[0]='2026-02-30',
    p=>p.daily.precipitation_probability_max[0]=101,p=>p.daily.temperature_2m_min[1]=28]){
    const p=payload();corrupt(p);await assert.rejects(read(p))
  }
  await assert.rejects(openMeteo(async()=>new Response(null,{status:429})).read(loc))
  await assert.rejects(openMeteo(async()=>{throw Error('timeout')}).read(loc))
})
test('public HTTP, injected FX23–26, PG restart, shared refresh and isolation',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href)
  let now=Date.parse('2026-12-16T09:00:00+07:00'),calls=0,failure=false
  const clock=()=>new Date(now)
  const port={source:'FIXTURE',async read(...args){
    calls++
    if(failure)throw Error('timeout')
    return fixture().read(...args)
  }}
  const service=new WeatherService(db,port,clock)
  const app=await createApp(db,service)
  t.after(async()=>{await app.close();await db.$disconnect()})
  await app.listen(0,'127.0.0.1');await seedCatalog(db)
  async function get(params,status=200){
    const r=await fetch(await app.getUrl()+'/api/v1/weather?'+new URLSearchParams(params))
    assert.equal(r.status,status)
    const j=await r.json()
    if(status===200){assert.ok(j.requestId&&j.sourceTime);return j.data}
    return j.error.code
  }
  assert.equal((await get({locationId})).status,'NO_DATE')
  for(const bad of [{locationId:'bad'},{contextRevision:0},{contextRevision:2147483648},{checkIn:'2026-02-30'},{url:'invalid'}])
    assert.equal(await get({...q,...bad},400),'INVALID_INPUT')
  assert.equal(await get({...q,locationId:randomUUID()},404),'NOT_FOUND')
  assert.equal(calls,0)
  const group=await Promise.all(Array.from({length:8},(_,i)=>get({...q,contextRevision:i+1})))
  assert.equal(calls,1);assert.equal(group[3].contextRevision,4)
  const first=group[3]
  assert.equal(first.status,'COVERED');assert.equal(first.days.length,3)
  assert.equal(first.days.at(-1).date,q.checkOut);assert.equal(first.sourceTime,null)
  assert.equal(first.timezone,timezone);assert.equal(first.fetchedAt,clock().toISOString())
  assert.deepEqual(await new WeatherService(db,port,clock).get(q),first)
  const partial={...q,checkIn:'2026-12-21',checkOut:'2026-12-23'}
  assert.deepEqual((await get(partial)).missingDates,['2026-12-23'])
  assert.equal((await get({...q,checkIn:'2027-01-20',checkOut:'2027-01-22'})).status,'OUT_OF_RANGE')
  now+=3599999;await get(q);assert.equal(calls,1)
  now++;failure=true
  const stale=await get(partial)
  assert.equal(stale.status,'STALE');assert.equal(stale.coverage,'PARTIAL');assert.equal(stale.fetchedAt,first.fetchedAt)
  now+=10800000;assert.equal((await get(q)).freshness,'STALE')
  const other=new WeatherService(db,openMeteo(async()=>Response.json({})),clock)
  assert.equal((await other.get(q)).status,'ERROR')
  assert.equal(await db.forecastSnapshot.count(),1)
  const live=new WeatherService(db,openMeteo(async()=>Response.json(payload())),clock)
  const gap=await live.get(q);assert.deepEqual(gap.missingDates,['2026-12-21'])
  assert.equal(gap.sourceTime,null);assert.equal(gap.source,'OPEN_METEO')
  assert.equal(await db.forecastSnapshot.count(),2)
  now+=6000;failure=false;const prior=calls
  await Promise.all([get(q),get(q),get(q)])
  assert.equal(calls,prior+1);assert.equal(await db.forecastSnapshot.count(),3)
})
