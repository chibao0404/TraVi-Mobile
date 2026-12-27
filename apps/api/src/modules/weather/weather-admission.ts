import {createHash,randomUUID} from 'node:crypto'
import {closeSync,existsSync,fsyncSync,openSync,readFileSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {cloudAuth} from '../identity/firebase.js'
import {fixture,openMeteo} from './weather.adapters.js'

const endpoint='https://api.open-meteo.com/v1/forecast'
const catalog={id:'139b691a-1e30-5734-83cf-32e30503cf14',latitude:11.94,longitude:108.44,timezone:'Asia/Ho_Chi_Minh'}
const folder=join(homedir(),'.travi-weather-v2')
const minute=60000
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
export function admit(root:string,clock:()=>number,send:typeof fetch,id:string,digest:string){
  // The local operator pins both the ID and exact bytes. Never import a v1 ticket.
  requireGate(typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)&&
    id!=='ebb2aea4-8f05-4de9-abc7-16e9ad361c33')
  const dir=join(root,id),active=join(root,'ACTIVE'),consumed=join(root,id+'.consumed')
  const ticket=join(dir,'ticket.json'),claim=join(dir,'claimed')
  const raw=readFileSync(ticket,'utf8')
  requireGate(createHash('sha256').update(raw).digest('hex')===digest)
  const approval=JSON.parse(raw)
  const {activated,expires,deadline,limit}=approval
  const now=clock()
  requireGate(Object.keys(approval).sort().join(',')==='activated,deadline,expires,id,limit'&&approval.id===id&&
    [activated,expires,deadline,now].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000)&&
    activated<=now&&now<expires&&expires<=deadline&&expires-activated<=30*minute&&
    Number.isInteger(limit)&&limit>=1&&limit<=3&&!existsSync(join(dir,'STOP'))&&
    !existsSync(consumed)&&!existsSync(claim))
  // No automatic unlock, including on process exit, partial writes or crash.
  const owner=randomUUID()
  const marker={id,digest,owner,pid:process.pid,claimedAt:now}
  once(active,marker)
  once(consumed,marker)
  once(claim,owner)
  function verify(time:number){
    requireGate(time>=now&&time<expires&&!existsSync(join(dir,'STOP'))&&
      readFileSync(ticket,'utf8')===raw&&JSON.parse(readFileSync(claim,'utf8'))===owner&&
      readFileSync(active,'utf8')===JSON.stringify(marker)&&readFileSync(consumed,'utf8')===JSON.stringify(marker))
  }
  let seq=0,closed=false
  const adapter:ReturnType<typeof openMeteo>={source:'OPEN_METEO',async read(location){
    requireGate(location.id===catalog.id&&Number(location.latitude)===catalog.latitude&&
      Number(location.longitude)===catalog.longitude&&location.timezone===catalog.timezone)
    requireGate(!closed&&seq<limit)
    const start=clock()
    try{
      verify(start)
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
        const dispatch=clock()
        verify(dispatch)
        const remaining=expires-dispatch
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

/** Real forecasts for every city, approved by the owner on 26/12/2026. Only public city coordinates leave the machine.
 * Results are stored for an hour, so 14 cities need at most 336 requests a day. The ceiling stops anything beyond that. */
export function demoWeather(send:typeof fetch=fetch,now=Date.now,perDay=1000):ReturnType<typeof openMeteo>{
  const sent:number[]=[]
  return openMeteo(async(url,init)=>{
    const at=now()
    while(sent.length&&at-sent[0]>=1440*minute)sent.shift()
    requireGate(sent.length<perDay)
    sent.push(at)
    return send(url,init)
  },true)
}
export function profile(env:NodeJS.ProcessEnv){
  const flag=env.WEATHER_LIVE_ENABLED
  if(flag===undefined||flag==='false')return fixture()
  requireGate(flag==='true'&&!env.CI&&!env.GITHUB_ACTIONS&&!env.NODE_TEST_CONTEXT&&
    env.NODE_ENV==='development'&&env.BIND_HOST==='127.0.0.1'&&env.PORT==='3000'&&
    (env.FIREBASE_AUTH_EMULATOR_HOST==='127.0.0.1:9099'||env.WEATHER_PROFILE==='demo'&&cloudAuth(env))&&
    ['academic-local','demo'].includes(env.WEATHER_PROFILE??''))
  if(env.WEATHER_PROFILE==='demo')return demoWeather()
  const db=new URL(env.DATABASE_URL??'')
  requireGate(db.protocol==='postgresql:'&&db.hostname==='127.0.0.1'&&db.pathname==='/ie307_sl00_test'&&
    !!db.port&&db.port!=='5432'&&!db.search)
  return admit(folder,Date.now,fetch,env.WEATHER_ADMISSION_ID??'',env.WEATHER_APPROVAL_SHA256??'')
}
