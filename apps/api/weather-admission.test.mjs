import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {admit,profile} from './dist/weather-admission.js'
import {smokeAdapter,WeatherService} from './dist/weather.js'
const location={id:'139b691a-1e30-5734-83cf-32e30503cf14',latitude:11.94,longitude:108.44,timezone:'Asia/Ho_Chi_Minh'}
const start=Date.parse('2026-12-23T12:10Z')
const query={locationId:location.id,checkIn:'2026-12-23',checkOut:'2026-12-25'}
const payload=()=>({timezone:location.timezone,daily_units:{time:'iso8601',weather_code:'wmo code',precipitation_probability_max:'%',temperature_2m_min:'°C',temperature_2m_max:'°C'},
 daily:{time:Array.from({length:16},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10)),weather_code:Array(16).fill(3),
 precipitation_probability_max:Array(16).fill(0),temperature_2m_min:Array(16).fill(null),temperature_2m_max:Array(16).fill(21)}})
function setup(send=async()=>Response.json(payload()),limit=3){
 const dir=mkdtempSync(join(tmpdir(),'weather-test-'))
 const ticket={id:randomUUID(),activated:start,expires:start+60000,limit}
 const file=join(dir,'ticket.json')
 writeFileSync(file,JSON.stringify(ticket))
 let now=start,calls=0
 const clock=()=>now
 const open=()=>admit(dir,clock,async(url,init)=>{
   calls++
   assert.equal(JSON.parse(readFileSync(join(dir,'attempt-'+calls+'.json'))).seq,calls)
   const u=new URL(url)
   assert.equal(u.origin+u.pathname,'https://api.open-meteo.com/v1/forecast')
   assert.deepEqual([...u.searchParams.keys()],['latitude','longitude','timezone','forecast_days','temperature_unit','daily'])
   assert.equal(init.redirect,'error')
   return send()
 })
 return {dir,file,open,clock,advance:ms=>now+=ms,count:()=>calls}
}
test('LVA01 fixture defaults, bad profile and legacy smoke closed',()=>{
 assert.equal(profile({}).source,'FIXTURE')
 assert.equal(profile({CI:'true',WEATHER_LIVE_ENABLED:'false'}).source,'FIXTURE')
 for(const env of [{CI:'true'},{NODE_ENV:'test'},{BIND_HOST:'0.0.0.0'},{}])
   assert.throws(()=>profile({...env,WEATHER_LIVE_ENABLED:'true'}))
 assert.throws(()=>profile({WEATHER_LIVE_ENABLED:'yes'}))
 assert.throws(()=>smokeAdapter())
})
test('LVA02 durable claim, concurrent attempts capped across keys and restart',async()=>{
 const t=setup(),a=t.open()
 assert.throws(t.open)
 const read=loc=>a.read(loc,new Date(start))
 for(const item of [{...location,id:randomUUID()},{...location,latitude:1},{...location,timezone:'UTC'}])await assert.rejects(read(item))
 assert.equal(t.count(),0)
 const results=await Promise.allSettled(Array.from({length:6},()=>read(location)))
 assert.equal(results.filter(r=>r.status==='fulfilled').length,3)
 assert.equal(t.count(),3)
 unlinkSync(t.file);assert.throws(t.open)
})
test('LVA02 clock, kill, lost ledger and changed authority close permanently',async()=>{
 for(const change of [t=>t.advance(60000),t=>writeFileSync(join(t.dir,'STOP'),''),t=>unlinkSync(t.file),
  t=>unlinkSync(join(t.dir,'claimed')),t=>writeFileSync(t.file,'{}')]){
   const t=setup(),a=t.open();change(t)
   await assert.rejects(a.read(location,new Date(start)))
   assert.equal(t.count(),0)
 }
})
test('LVA05 bad provider closed, counted exactly once even after timeout or malformed response',async()=>{
 for(const send of [()=>new Response(null,{status:429}),()=>new Response(null,{status:503}),()=>{throw Error('timeout')},
  ...[p=>p.timezone='UTC',p=>p.daily_units.temperature_2m_min='°F',p=>p.daily.time.pop(),p=>p.daily.time.reverse(),
   p=>p.daily.weather_code[1]=120,p=>p.daily.temperature_2m_max[2]=500,p=>p.daily.precipitation_probability_max[1]=-1,
   p=>p.daily.time[0]='2027-02-30',p=>delete p.daily].map(mutate=>()=>{const p=payload();mutate(p);return Response.json(p)})]){
    const t=setup(send),a=t.open()
    for(let i=0;i<2;i++)await assert.rejects(a.read(location,new Date(start)))
    assert.equal(t.count(),1);assert.throws(t.open)
 }
})
test('LVA04/05 real service boundaries with injected provider and store',async()=>{
 const t=setup(undefined,1),a=t.open()
 let row=null
 const db={location:{findUnique:async()=>location},forecastSnapshot:{
   findFirst:async({where})=>row?.source===where.source?row:null,
   create:async({data})=>row=data}}
 const s=new WeatherService(db,a,()=>new Date(t.clock()))
 for(const q of [{mode:'live'},{url:'http://example.invalid'},{checkIn:'2026-02-30'},{checkOut:query.checkIn}])
   await assert.rejects(s.get({...query,...q}))
 assert.equal((await s.get({locationId:location.id})).status,'NO_DATE')
 assert.equal(t.count(),0)
 const [first,overlap]=await Promise.all([s.get(query),s.get({...query,checkIn:'2026-12-24'})])
 assert.equal(first.days.length,3);assert.equal(first.source,'OPEN_METEO');assert.equal(first.days[0].rainProbabilityPct,0)
 assert.equal(first.days[0].temperatureMinC,null);assert.equal(overlap.days.length,2)
 assert.equal((await s.get({...query,checkOut:'2027-01-10'})).status,'PARTIAL')
 assert.equal((await s.get({...query,checkIn:'2027-02-01',checkOut:'2027-02-02'})).status,'OUT_OF_RANGE')
 t.advance(60001);assert.equal((await s.get(query)).status,'COVERED')
 t.advance(3600000);const stale=await s.get(query)
 assert.equal(stale.fetchedAt,first.fetchedAt);assert.equal(stale.status,'STALE')
 row=null;t.advance(6000);assert.equal((await s.get(query)).status,'ERROR')
 assert.equal(t.count(),1)
})
