// Dedicated local operator. No public route or environment switch enables Live.
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {join,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {userInfo} from 'node:os'
import {registerHooks} from 'node:module'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const root='C:\\ProgramData\\TraVi\\SL06Runtime'
const entry=fileURLToPath(import.meta.url)
const image=join(dirname(entry),'../../..')
const emit=v=>console.log(JSON.stringify(v))
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const off=()=>existsSync(join(root,'STOP'))&&!existsSync(join(root,'typed-permit.json'))
function checkHistory(){
 assert(off())
 const live=join(root,'live'),files=readdirSync(live).filter(n=>/^slot-\d+$/.test(n))
 const now=Date.now()
 let day=0,tokens=0
 const roles={WORK:0,OWNER:0}
 assert.equal(files.length,15)
 for(let i=0;i<files.length;i++){
  const dir=join(live,'slot-'+i)
  assert(existsSync(join(dir,'closed'))&&existsSync(join(dir,'STOP')))
  const g=read(join(dir,'grant'))
  assert(g.campaign!=='SL06_ACTION_INTEGRATED_V1')
  const names=readdirSync(dir).filter(n=>n.endsWith('.reserved'))
  assert.equal(names.length,[1,10,1,3,3,1,1,3,1,1,1,1,1,1,4][i])
  if(g.campaign==='SL06_TYPED_RETEST')roles[g.role]+=names.length
  for(const n of names){
   const {at,total}=read(join(dir,n))
   assert(Number.isSafeInteger(at)&&at>0&&now-at>=60000)
   if(now-at<86400000){
    assert(Number.isSafeInteger(total)&&total>0&&total<=5120)
    day++;tokens+=total
   }
  }
 }
 assert(roles.WORK===7&&roles.OWNER===5&&day+8<=80&&tokens+40960<=180000)
 return {day,tokens,roles}
}
let step='identity'
async function run(){
 const dry=process.argv[2]==='--offline'
 assert(!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&!process.execArgv.length&&!process.env.GROQ_API_KEY)
 assert(process.env.AI_LIVE_ENABLED==='false'&&process.env.WEATHER_LIVE_ENABLED==='false'&&process.env.SL06_CALIBRATION==='false')
 if(!dry)assert(entry===join(root,'action-integrated-v1/apps/api/evaluation/sl06.integrated.mjs')&&userInfo().username==='TraViSL06Run'&&off())
 step='manifest'
 const mf=join(image,'manifest.json'),manifest=read(mf)
 const verify=()=>{
  assert.equal(hash(process.execPath),manifest.node)
  for(const [f,h] of Object.entries(manifest.files))assert.equal(hash(join(image,f)),h)
  return hash(mf)
 }
 const snapshot=verify()
 registerHooks({load(url,ctx,next){
  if(!url.startsWith('node:'))assert(Object.hasOwn(manifest.files,relative(image,fileURLToPath(url)).replaceAll('\\','/')))
  return next(url,ctx)
 }})
 step='imports'
 const {actionProposal,openDemo}=await import('../dist/evaluation/ai-demo.js')
 const {matrix}=await import('./sl06.matrix.mjs')
 const lines=createInterface({input:process.stdin,terminal:false})[Symbol.asyncIterator]()
 const line=async()=>{const v=await lines.next();assert(!v.done);return v.value}
 step='fixture'
 const url=await line()
 assert(/^postgresql:\/\/sl06_fixture:[a-zA-Z0-9]+@127\.0\.0\.1:55476\/action_[a-f0-9]+$/.test(url))
 process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
 process.env.SL04_FIXTURE='1'
 process.env.BIND_HOST='127.0.0.1'
 let stopped=false
 await matrix(url,async port=>{
  if(dry){
   step='offline'
   const {drySession}=await import('./sl06.dry.mjs')
   return drySession(port,emit)
  }
  step='history'
  const counts=checkHistory()
  const p=actionProposal(snapshot,randomUUID(),Date.now())
  emit({p,counts})
  step='permit'
  assert.equal(await line(),p.id)
  const close=openDemo(port,p,verify,e=>{
   if(e.event==='STOP')stopped=true
   emit(e)
  })
  step='matrix'
  emit({event:'READY',expiry:p.expires})
  return {bind:close.bind,stop:close,stopped:()=>stopped}
 },emit,true)
 emit({event:'COMPLETE'})
}
run().then(()=>process.exit(0)).catch(()=>{emit({event:'RUNTIME_STOP',step});process.exit(1)})
