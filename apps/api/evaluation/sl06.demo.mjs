// Protected local operator entry, never imported by application startup.
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {join,relative} from 'node:path'
import {userInfo} from 'node:os'
import {registerHooks} from 'node:module'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const root='C:\\ProgramData\\TraVi\\SL06Runtime'
const image=join(root,'typed-demo-v3')
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const emit=o=>console.log(JSON.stringify(o))
async function run(){
 assert.equal(fileURLToPath(import.meta.url),join(image,'apps/api/evaluation/sl06.demo.mjs'))
 assert.equal(userInfo().username,'TraViSL06Run')
 assert(existsSync(join(root,'STOP'))&&!existsSync(join(root,'typed-permit.json')))
 assert(!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&!process.execArgv.length)
 const mf=join(image,'manifest.json'),manifest=JSON.parse(readFileSync(mf,'utf8'))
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
 const {proposal,openDemo}=await import('../dist/evaluation/ai-demo.js')
 const {FixtureModel}=await import('../dist/modules/assistant/model/model-gateway.js')
 const {openDatabase}=await import('../dist/core/database.js')
 const {createApp}=await import('../dist/app.module.js')
 const {seedCatalog}=await import('../dist/seed/catalog-seed.js')
 const lines=createInterface({input:process.stdin,terminal:false})[Symbol.asyncIterator]()
 const line=async()=>{const v=await lines.next();assert(!v.done);return v.value}
 const url=await line()
 assert(/^postgresql:\/\/ie307:[a-f0-9]{32}@127\.0\.0\.1:\d{4,5}\/ie307_sl00_test$/.test(url))
 assert.notEqual(new URL(url).port,'5432')
 process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
 process.env.SL04_FIXTURE='1'
 process.env.BIND_HOST='127.0.0.1'
 const db=openDatabase(url)
 const app=await createApp(db)
 if(await db.location.count()===0)await seedCatalog(db)
 assert.equal(await db.booking.count(),0)
 const port=app.get(FixtureModel)
 const role=await line()
 assert(['WORK','OWNER'].includes(role))
 const p=proposal(snapshot,randomUUID(),Date.now(),role)
 emit(p)
 assert.equal(await line(),p.id)
 let stop=false
 const off=openDemo(port,p,verify,event=>{
   emit(event)
   if(event.event==='STOP')stop=true
 })
 try{
   await app.listen(3060,'127.0.0.1')
   emit({event:'READY',role,expiry:p.expires})
   while(!stop)await new Promise(resolve=>setTimeout(resolve,150))
   await new Promise(resolve=>setTimeout(resolve,2500))
 }finally{off();await app.close();await db.$disconnect()}
}
run().then(()=>process.exit(0)).catch(()=>{emit({event:'RUNTIME_STOP'});process.exit(1)})
