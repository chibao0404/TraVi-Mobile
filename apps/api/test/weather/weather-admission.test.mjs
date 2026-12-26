import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {admit,profile,demoWeather} from '../../dist/modules/weather/weather-admission.js'
import {smokeAdapter} from '../../dist/modules/weather/weather.adapters.js'
import {WeatherService} from '../../dist/modules/weather/weather.service.js'
const location={id:'139b691a-1e30-5734-83cf-32e30503cf14',latitude:11.94,longitude:108.44,timezone:'Asia/Ho_Chi_Minh'}
const start=Date.parse('2026-12-23T12:10Z')
const query={locationId:location.id,checkIn:'2026-12-23',checkOut:'2026-12-25'}
const payload=()=>({timezone:location.timezone,daily_units:{time:'iso8601',weather_code:'wmo code',precipitation_probability_max:'%',temperature_2m_min:'°C',temperature_2m_max:'°C'},
 daily:{time:Array.from({length:16},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10)),weather_code:Array(16).fill(3),
 precipitation_probability_max:Array(16).fill(0),temperature_2m_min:Array(16).fill(null),temperature_2m_max:Array(16).fill(21)}})
function setup(send=async()=>Response.json(payload()),limit=3){
 const root=mkdtempSync(join(tmpdir(),'weather-test-'))
 const ticket={id:randomUUID(),activated:start,deadline:start+60000,expires:start+60000,limit}
 const dir=join(root,ticket.id)
 mkdirSync(dir)
 const file=join(dir,'ticket.json')
 writeFileSync(file,JSON.stringify(ticket))
 let now=start,calls=0
 const clock=()=>now
 const open=()=>admit(root,clock,async(url,init)=>{
   calls++
   assert.equal(JSON.parse(readFileSync(join(dir,'attempt-'+calls+'.json'))).seq,calls)
   const u=new URL(url)
   assert.equal(u.origin+u.pathname,'https://api.open-meteo.com/v1/forecast')
   assert.deepEqual([...u.searchParams.keys()],['latitude','longitude','timezone','forecast_days','temperature_unit','daily'])
   assert.equal(init.redirect,'error')
   return send()
 },ticket.id,hash(JSON.stringify(ticket)))
 return {root,ticket,dir,file,open,clock,advance:ms=>now+=ms,count:()=>calls}
}
test('LVA01 fixture defaults, bad profile and legacy smoke closed',()=>{
 assert.equal(profile({}).source,'FIXTURE')
 assert.equal(profile({CI:'true',WEATHER_LIVE_ENABLED:'false'}).source,'FIXTURE')
 for(const env of [{CI:'true'},{NODE_ENV:'test'},{BIND_HOST:'0.0.0.0'},{}])
   assert.throws(()=>profile({...env,WEATHER_LIVE_ENABLED:'true'}))
 assert.throws(()=>profile({WEATHER_LIVE_ENABLED:'yes'}))
 assert.throws(()=>smokeAdapter())
})
test('demo profile is explicit and local, covers every city and has a daily ceiling',async()=>{
 const env={NODE_ENV:'development',BIND_HOST:'127.0.0.1',PORT:'3000',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',WEATHER_LIVE_ENABLED:'true',WEATHER_PROFILE:'demo'}
 assert.equal(profile(env).source,'OPEN_METEO')
 for(const bad of [{CI:'1'},{NODE_TEST_CONTEXT:'x'},{BIND_HOST:'0.0.0.0'},{WEATHER_PROFILE:'other'},{WEATHER_PROFILE:undefined}])assert.throws(()=>profile({...env,...bad}))
 let at=0;const urls=[],a=demoWeather(async url=>{urls.push(new URL(url));return Response.json({timezone:'Asia/Ho_Chi_Minh',
   daily_units:{time:'iso8601',weather_code:'wmo code',precipitation_probability_max:'%',temperature_2m_min:'°C',temperature_2m_max:'°C'},
   daily:{time:['2027-01-01'],weather_code:[3],precipitation_probability_max:[20],temperature_2m_min:[20],temperature_2m_max:[27]}})},()=>at,2)
 const city={latitude:16.0544,longitude:108.2022,timezone:'Asia/Ho_Chi_Minh'}
 assert.equal((await a.read(city,new Date()))[0].temperatureMaxC,27);await a.read(city,new Date())
 await assert.rejects(a.read(city,new Date()));assert.equal(urls.length,2);assert.equal(urls[0].searchParams.get('latitude'),'16.0544')
 at=86400000;await a.read(city,new Date());assert.equal(urls.length,3)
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
import {mkdirSync,renameSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const legacy='ebb2aea4-8f05-4de9-abc7-16e9ad361c33'
const hash=raw=>createHash('sha256').update(raw).digest('hex')
function provision(root,activated,id=randomUUID(),extra={}){
 const dir=join(root,id)
 mkdirSync(dir,{recursive:true})
 const raw=JSON.stringify({id,activated,expires:activated+60000,deadline:activated+90000,limit:1,...extra})
 writeFileSync(join(dir,'ticket.json'),raw)
 return {dir,id,raw}
}
// Exercise the deployment selector in a separate process with a disposable HOME.
// No inherited live config, no network transport, no access to actual approval files.
function launch(home,t,now,env={}){
 const code=`
 import os from 'node:os'
 import {syncBuiltinESMExports} from 'node:module'
 os.homedir=()=>process.env.MOCK_HOME
 syncBuiltinESMExports()
 Date.now=()=>${now}
 globalThis.fetch=()=>process.exit(88)
 const {profile}=await import('../../dist/modules/weather/weather-admission.js')
 try{
 const a=profile({WEATHER_LIVE_ENABLED:'true',WEATHER_PROFILE:'academic-local',
 NODE_ENV:'development',BIND_HOST:'127.0.0.1',PORT:'3000',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',
 DATABASE_URL:'postgresql://127.0.0.1:5444/ie307_sl00_test',
 WEATHER_ADMISSION_ID:'${t.id}',WEATHER_APPROVAL_SHA256:'${hash(t.raw)}',...${JSON.stringify(env)}})
 console.log(a.source)
 }catch(e){console.log('DENIED',e.message)}
 `
 const r=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:fileURLToPath(new URL('.',import.meta.url)),env:{MOCK_HOME:home,SystemRoot:process.env.SystemRoot||''},encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 return r.stdout.trim()
}
for(const later of [true,false])test('F01 profile '+(later?'independent next day':'distinct ID after historical closure'),()=>{
 const home=mkdtempSync(join(tmpdir(),'f01-')),root=join(home,'.travi-weather-v2')
 const now=start+(later?86400000:0),a=provision(root,now)
 const old=join(home,'.travi-weather-v1')
 mkdirSync(old)
 writeFileSync(join(old,'ticket.json'),a.raw)
 const marker=join(home,'.travi-weather-v1-consumed')
 if(!later)writeFileSync(marker,'closed')
 assert.equal(launch(home,a,now),'OPEN_METEO')
 if(!later)assert.equal(readFileSync(marker,'utf8'),'closed')
 const b=provision(root,now)
 assert.match(launch(home,b,now),/^DENIED/)
 assert.equal(existsSync(join(root,b.id+'.consumed')),false)
 writeFileSync(join(a.dir,'STOP'),'')
 assert.match(launch(home,b,now),/^DENIED/)
 renameSync(join(root,'ACTIVE'),join(a.dir,'retired'))
 assert.match(launch(home,a,now),/^DENIED/)
 assert.equal(launch(home,b,now),'OPEN_METEO')
})
test('F01 legacy, unknown, mutated or invalid approval cannot take the lock',()=>{
 const root=mkdtempSync(join(tmpdir(),'deny-'))
 let calls=0
 const open=(id,digest)=>admit(root,()=>start,async()=>{calls++},id,digest)
 for(const extra of [{id:legacy},{id:randomUUID()},{activated:start+1},{expires:start},
   {deadline:start+59999},{deadline:null},{deadline:undefined},{deadline:start+2000000,expires:start+1800001},
   {limit:0},{limit:4},{limit:1.1},{limit:'2'},{closed:true},{unexpected:1}]){
   const t=provision(root,start,extra.id===legacy?legacy:randomUUID(),extra)
   assert.throws(()=>open(t.id,hash(t.raw)))
 }
 const t=provision(root,start)
 assert.throws(()=>open(randomUUID(),hash(t.raw)))
 assert.throws(()=>open(t.id,''))
 writeFileSync(join(t.dir,'ticket.json'),t.raw+' ')
 assert.throws(()=>open(t.id,hash(t.raw)))
 writeFileSync(join(t.dir,'STOP'),'')
 assert.throws(()=>open(t.id,hash(t.raw+' ')))
 assert.equal(existsSync(join(root,'ACTIVE')),false)
 assert.equal(calls,0)
})
test('F01 same ID stays consumed after ledger loss and explicit retirement',async()=>{
 const t=setup(),a=t.open()
 await a.read(location,new Date(start))
 renameSync(t.dir,t.dir+'.lost')
 renameSync(join(t.root,'ACTIVE'),join(t.root,'retired'))
 mkdirSync(t.dir)
 writeFileSync(t.file,JSON.stringify(t.ticket))
 assert.throws(t.open)
 await assert.rejects(a.read(location,new Date(start)))
 assert.equal(t.count(),1)
})
test('F01 missing claim, missing lock or changed approval latches closed',async()=>{
 for(const file of [t=>join(t.root,t.ticket.id+'.consumed'),t=>join(t.root,'ACTIVE'),t=>t.file]){
   const t=setup(),a=t.open(),path=file(t),raw=readFileSync(path)
   unlinkSync(path)
   if(path===t.file)writeFileSync(path,JSON.stringify({...t.ticket,limit:2}))
   await assert.rejects(a.read(location,new Date(start)))
   writeFileSync(path,raw)
   await assert.rejects(a.read(location,new Date(start)))
   assert.equal(t.count(),0)
 }
})
test('F01 CI and unknown configured ID fail before claim with otherwise valid profile',()=>{
 const home=mkdtempSync(join(tmpdir(),'ci-')),root=join(home,'.travi-weather-v2')
 const t=provision(root,start)
 for(const env of [{CI:'true'},{GITHUB_ACTIONS:'true'},{NODE_TEST_CONTEXT:'child-v8'},{WEATHER_ADMISSION_ID:randomUUID()}])
   assert.match(launch(home,t,start,env),/^DENIED/)
 assert.equal(existsSync(join(root,'ACTIVE')),false)
})
test('F01 active parent excludes child, next day mock works without resetting history',async()=>{
 const home=mkdtempSync(join(tmpdir(),'exclusive-')),root=join(home,'.travi-weather-v2')
 const a=provision(root,start),b=provision(root,start),next=start+86400000
 const first=admit(root,()=>start,async()=>Response.json(payload()),a.id,hash(a.raw))
 assert.match(launch(home,b,start),/^DENIED EEXIST/)
 await first.read(location,new Date(start))
 await assert.rejects(first.read(location,new Date(start)))
 const original=readFileSync(join(a.dir,'result-1.json'))
 writeFileSync(join(a.dir,'STOP'),'')
 renameSync(join(root,'ACTIVE'),join(a.dir,'retired'))
 const c=provision(root,next)
 let calls=0
 const second=admit(root,()=>next,async()=>{
   calls++
   const p=payload()
   p.daily.time=p.daily.time.map(d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10))
   return Response.json(p)
 },c.id,hash(c.raw))
 await second.read(location,new Date(next))
 assert.equal(calls,1)
 assert.deepEqual(readFileSync(join(a.dir,'result-1.json')),original)
 assert.ok(existsSync(join(a.dir,'STOP')))
 assert.ok(existsSync(join(root,a.id+'.consumed')))
})
