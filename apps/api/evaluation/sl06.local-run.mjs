// Operator-only snapshot entry. No import from application startup.
import {createHash,randomUUID} from 'node:crypto'
import {existsSync,openSync,readFileSync,mkdirSync,mkdtempSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {registerHooks} from 'node:module'
import {tmpdir,userInfo} from 'node:os'
import {join,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const image=fileURLToPath(new URL('../../../',import.meta.url))
const root='C:\\ProgramData\\TraVi\\SL06Runtime'
const op=process.argv[2]
const mock=op==='mock'
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
async function run(){
 assert(['mock','probe','once'].includes(op))
 if(!mock){
   assert.equal(image,join(root,'snapshot')+'\\')
   assert.equal(userInfo().username,'TraViSL06Run')
   assert(existsSync(join(root,'STOP'))&&!existsSync(join(root,'local-permit.json')))
   assert(!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&!process.execArgv.length)
 }
 for(const k of ['AI_LIVE_ENABLED','WEATHER_LIVE_ENABLED','SL06_CALIBRATION'])assert.equal(process.env[k],'false')
 const manifest=JSON.parse(readFileSync(join(image,'manifest.json'),'utf8'))
 assert.equal(hash(process.execPath),manifest.node)
 for(const [f,h] of Object.entries(manifest.files))assert.equal(hash(join(image,f)),h)
 registerHooks({load(url,context,next){
   if(!url.startsWith('node:')){
     const path=relative(image,fileURLToPath(url)).replaceAll('\\','/')
     assert(Object.hasOwn(manifest.files,path),'Unlisted module')
   }
   return next(url,context)
 }})
 const {imageIdentity,localProposal,attachLocalCalibration,rehearseLocal,digest,model}=await import('../dist/evaluation/ai-admission.js')
 const {createApp}=await import('../dist/app.module.js')
 const {openDatabase}=await import('../dist/core/database.js')
 const {FixtureModel}=await import('../dist/modules/assistant/model/model-gateway.js')
 const {Identity}=await import('../dist/modules/identity/identity.service.js')
 const {seedCatalog}=await import('../dist/seed/catalog-seed.js')
 const identity={sha:manifest.sha,tree:manifest.tree,bundle:manifest.bundle,snapshot:digest(manifest)}
 if(op==='probe'){
   assert.deepEqual(identity,imageIdentity())
   for(const file of [process.execPath,process.argv[1],join(image,'manifest.json'),join(root,'authority-test.txt')]){
     assert.throws(()=>openSync(file,'r+'),e=>e.code==='EACCES'||e.code==='EPERM')
   }
   assert.throws(()=>attachLocalCalibration({}),/LOCAL_OFF/)
   console.log('PROBE_OK '+identity.snapshot)
   return
 }
 const lines=createInterface({input:process.stdin,terminal:false})[Symbol.asyncIterator]()
 const line=async()=>{const v=await lines.next();assert(!v.done);return v.value}
 const url=mock?process.env.DATABASE_URL:await line()
 assert(/^postgresql:\/\/ie307:[a-f0-9]{32}@127\.0\.0\.1:\d{4,5}\/ie307_sl00_test$/.test(url))
 assert.notEqual(new URL(url).port,'5432')
 const db=openDatabase(url)
 const app=await createApp(db)
 let close
 try{
   assert.equal(await db.appUser.count(),0)
   assert.equal(await db.booking.count(),0)
   const {checkIn,checkOut}=await seedCatalog(db)
   assert.equal(checkIn,'2026-12-28')
   assert.equal(checkOut,'2026-12-30')
   const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'GUEST'}})
   const bearer=randomUUID()
   app.get(Identity).verify=async token=>{
     assert.equal(token,bearer)
     return {...user,expiresAt:Date.now()+60000}
   }
   await app.listen(0,'127.0.0.1')
   const api=async(path,body,status)=>{
     const res=await fetch(await app.getUrl()+'/api/v1/'+path,{method:body?'POST':'GET',redirect:'error',
       headers:{authorization:bearer,'content-type':'application/json'},body:JSON.stringify(body)})
     assert.equal(res.status,status)
     return (await res.json()).data
   }
   const criteria={locationId:'139b691a-1e30-5734-83cf-32e30503cf14',checkIn,checkOut,guests:2,
     budgetTotalVnd:3000000,mandatory:[],preferences:[],sort:'RELEVANCE'}
   const scope={bookingId:null,stayId:null,roomId:null,imageId:null,imageVersion:null}
   const context=await api('contexts',{criteria,scope},201)
   const turnId=randomUUID()
   const port=app.get(FixtureModel)
   const permit=localProposal(identity,digest(randomUUID()),digest(user.id),digest(turnId),Date.now())
   let attempts=0
   if(mock){
     const dir=mkdtempSync(join(tmpdir(),'sl06-owner-mock-'))
     mkdirSync(join(dir,'rehearsal'))
     close=rehearseLocal(port,dir,()=>permit,identity,async()=>{
       attempts++
       const content=attempts===1?{version:'intent-v4',intent:'SEARCH',secondary:'NONE',uncertain:false,fields:[]}:
         {version:'compose-v3',cards:['r1','r2','r3'].map(alias=>({alias,reason:'TOTAL'}))}
       return Response.json({model,choices:[{finish_reason:'stop',message:{role:'assistant',content:JSON.stringify(content)}}],
         usage:{prompt_tokens:370,completion_tokens:80,total_tokens:450}},
         {headers:{'x-ratelimit-remaining-requests':'5','x-ratelimit-remaining-tokens':'4500',
          'x-ratelimit-reset-requests':'1h','x-ratelimit-reset-tokens':'4s'}})
     })
   }else{
     console.log(JSON.stringify(permit))
     assert.equal(await line(),permit.id)
     assert.deepEqual(JSON.parse(readFileSync(join(root,'local-permit.json'),'utf8')),permit)
     process.env.SL06_CALIBRATION='true'
     close=attachLocalCalibration(port)
   }
   const path='assistant/turns'
   await api(path,{turnId,contextId:context.id,contextRevision:1,text:'Còn chốn nào cho mình nghỉ chân?',
     inputSource:'TEXT',resultSetId:null,analysisId:null},202)
   const until=Date.now()+36000
   while(Date.now()<until){
     const row=await api(path+'/'+turnId,undefined,200)
     if(row.state!=='PROCESSING'){
       assert.equal(port.semantic,undefined)
       assert.equal(await db.booking.count(),0)
       assert.equal(await db.contextProposal.count(),0)
       if(mock)assert.equal(attempts,2)
       assert.equal(row.response?.status,'ANSWER')
       assert.deepEqual(row.response.roomCards.map(c=>c.price.totalVnd),[1600000,1800000,2200000])
       console.log(mock?'MOCK_OK 2 DETACHED':'API_ANSWER DETACHED')
       return
     }
     await new Promise(resolve=>setTimeout(resolve,100))
   }
   throw Error('TIMEOUT')
 }finally{
   close?.()
   await app.close()
   await db.$disconnect()
 }
}
run().catch(e=>{
 if(mock)console.error(e.code,e.stack?.split('\n').filter(l=>l.includes(' at ')).slice(0,5))
 console.log('LOCAL_STOP')
 process.exitCode=1
}).finally(()=>{process.env.SL06_CALIBRATION='false';process.stdin.unref?.()})
