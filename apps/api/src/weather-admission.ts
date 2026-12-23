import {closeSync,existsSync,fsyncSync,openSync,readFileSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {fixture,openMeteo} from './weather.js'

const endpoint='https://api.open-meteo.com/v1/forecast'
const catalog={id:'139b691a-1e30-5734-83cf-32e30503cf14',latitude:11.94,longitude:108.44,timezone:'Asia/Ho_Chi_Minh'}
const folder=join(homedir(),'.travi-weather-v1')
const minute=60000
// The signed-off v1 exercise ends before the Owner's local 19:58 deadline.
const cutoff=Date.parse('2026-12-23T12:57:00Z')

// No append or replacement. A crash after reservation consumes the attempt.
function once(file:string,data:unknown){
  const fd=openSync(file,'wx',0o600)
  try{writeFileSync(fd,JSON.stringify(data));fsyncSync(fd)}finally{closeSync(fd)}
}
function requireGate(ok:unknown):asserts ok{
  if(!ok)throw Error('Weather admission closed')
}

// The deployment entry point alone supplies the production transport and directory.
// Injected clocks and transports make denial and concurrent reservation testable offline.
export function admit(dir:string,clock:()=>number,send:typeof fetch){
  const ticket=join(dir,'ticket.json'),claim=join(dir,'claimed')
  const raw=readFileSync(ticket,'utf8')
  const {id,activated,expires,limit}=JSON.parse(raw)
  const now=clock()
  requireGate(typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)&&Number.isSafeInteger(activated)&&
    Number.isSafeInteger(expires)&&activated<=now&&now<expires&&expires-activated<=30*minute&&expires<=cutoff&&
    Number.isInteger(limit)&&limit>=1&&limit<=3&&!existsSync(join(dir,'STOP')))
  const owner=randomUUID()
  once(claim,owner)
  let seq=0,closed=false
  const adapter:ReturnType<typeof openMeteo>={source:'OPEN_METEO',async read(location){
    requireGate(location.id===catalog.id&&Number(location.latitude)===catalog.latitude&&
      Number(location.longitude)===catalog.longitude&&location.timezone===catalog.timezone)
    requireGate(!closed&&seq<limit)
    const start=clock()
    try{
      requireGate(start>=now&&start<expires&&!existsSync(join(dir,'STOP'))&&
        readFileSync(ticket,'utf8')===raw&&JSON.parse(readFileSync(claim,'utf8'))===owner)
      for(let i=1;i<=seq;i++){
        const previous=JSON.parse(readFileSync(join(dir,'attempt-'+i+'.json'),'utf8'))
        requireGate(previous.id===id&&previous.seq===i)
      }
    }catch(error){closed=true;throw error}
    const n=++seq
    const record={id,seq:n,utc:new Date(start).toISOString(),endpoint,remaining:limit-n}
    let status:number|null=null
    let success=false
    let daily:unknown
    try{
      once(join(dir,'attempt-'+n+'.json'),{...record,reason:'forecast cache miss or expiry'})
      const port=openMeteo(async(url,init)=>{
        requireGate(typeof url==='string'&&url.startsWith(endpoint+'?')&&init?.redirect==='error')
        const remaining=expires-clock()
        requireGate(remaining>0&&!existsSync(join(dir,'STOP')))
        const response=await send(url,{...init,signal:AbortSignal.timeout(Math.min(7000,remaining))})
        status=response.status
        requireGate(!response.redirected&&(!response.url||response.url===url)&&status===200)
        const payload=await response.json()
        const dates=payload?.daily?.time
        const today=new Intl.DateTimeFormat('sv-SE',{timeZone:catalog.timezone}).format(start)
        requireGate(Array.isArray(dates)&&dates.length===16&&dates.every((date,i)=>
          date===new Date(Date.parse(today)+86400000*i).toISOString().slice(0,10)))
        daily=dates.map((date,i)=>({date,code:payload.daily.weather_code[i],rain:payload.daily.precipitation_probability_max[i],
          low:payload.daily.temperature_2m_min[i],high:payload.daily.temperature_2m_max[i]}))
        return Response.json(payload)
      })
      const days=await port.read(location,new Date(start))
      once(join(dir,'forecast-'+n+'.json'),{...record,timezone:catalog.timezone,daily,days})
      success=true
      return days
    }catch(error){
      closed=true
      throw error
    }finally{
      try{
        once(join(dir,'result-'+n+'.json'),{...record,status,elapsedMs:clock()-start,
          reason:success?'validated':'network, admission or response failure',closed:closed||n===limit})
      }catch(error){closed=true;throw error}
    }
  }}
  return adapter
}

export function profile(env:NodeJS.ProcessEnv){
  const flag=env.WEATHER_LIVE_ENABLED
  if(flag===undefined||flag==='false')return fixture()
  requireGate(flag==='true'&&!env.CI&&!env.GITHUB_ACTIONS&&!env.NODE_TEST_CONTEXT&&
    env.NODE_ENV==='development'&&env.BIND_HOST==='127.0.0.1'&&env.PORT==='3000'&&
    env.FIREBASE_AUTH_EMULATOR_HOST==='127.0.0.1:9099'&&env.WEATHER_PROFILE==='academic-local')
  const db=new URL(env.DATABASE_URL??'')
  requireGate(db.protocol==='postgresql:'&&db.hostname==='127.0.0.1'&&db.pathname==='/ie307_sl00_test'&&
    !!db.port&&db.port!=='5432'&&!db.search)
  // Independent sibling tombstone survives loss of the ledger directory.
  once(join(homedir(),'.travi-weather-v1-consumed'),{claimedAt:new Date().toISOString()})
  return admit(folder,Date.now,fetch)
}
