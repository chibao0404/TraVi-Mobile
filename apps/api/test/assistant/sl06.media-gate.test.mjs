import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync,readdirSync,mkdtempSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {crc32,deflateSync} from 'node:zlib'
import sharp from 'sharp'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {TurnsService} from '../../dist/modules/assistant/turns.service.js'
import {MediaService} from '../../dist/modules/media/media.service.js'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'

test('Gate2 anonymous Auth Emulator + HTTP multipart + isolated PostgreSQL',async t=>{
 const u=new URL(process.env.DATABASE_URL)
 assert(u.hostname==='127.0.0.1'&&u.port==='55476'&&/^\/action_[a-f0-9]+$/.test(u.pathname))
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
 for(const flag of ['AI_LIVE_ENABLED','WEATHER_LIVE_ENABLED'])assert.equal(process.env[flag],'false')
 const db=openDatabase(u.href)
 assert.equal(await db.location.count(),0)
 const {checkIn,checkOut}=await seedCatalog(db)
 let app,base,gate
 const start=async()=>{
  app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  base=await app.getUrl()+'/api/v1/'
  gate=app.get(MediaService)
 }
 await start()
 t.after(async()=>{await app.close();await db.$disconnect()})
 const criteria={...draft,checkIn,checkOut,budgetTotalVnd:2000000}
 const api=async(actor,path,method='GET',data,status=200)=>{
  const form=data instanceof FormData
  const res=await fetch(base+path,{method,redirect:'error',headers:{authorization:actor,...form?{}:{'content-type':'application/json'}},body:form?data:JSON.stringify(data)})
  assert.equal(res.status,status,path.split('/')[0])
  const result=await res.json()
  return result.data
 }
 const fresh=async()=>{
  const res=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture',{method:'POST',headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}',redirect:'error'})
  assert.equal(res.status,200)
  const actor='Bearer '+(await res.json()).idToken
  const ctx=await api(actor,'contexts','POST',{criteria,scope:blankScope},201)
  return {actor,ctx}
 }
 const img=readFileSync(new URL('../../../../packages/design-tokens/assets/IMG-A-01.png',import.meta.url))
 const post=async({actor,ctx},bytes=img,mime='image/png',patch={},status=202)=>{
  const form=new FormData()
  form.append('metadata',JSON.stringify({requestId:randomUUID(),contextId:ctx.id,contextRevision:1,purpose:'FIND_SIMILAR_ROOM',question:'tìm phòng',roomId:null,imageId:null,imageVersion:null,...patch}))
  form.append('file',new Blob([bytes],{type:mime}),'synthetic.png')
  return api(actor,'media/analyze','POST',form,status)
 }
 const path=id=>'media/analyses/'+id
 const poll=async({actor},id,state)=>{
  for(let i=0;i<120;i++){
   const row=await api(actor,path(id))
   if(row.state!=='PROCESSING'&&row.mediaDeletedAt){
    assert.equal(row.state,state)
    if(state!=='COMPLETED'){assert.equal(row.observations.length,0);assert.equal(row.requiresConfirmation,false)}
    return row
   }
   await wait(60)
  }
  assert.fail('terminal response or cleanup missing')
 }
 const a=await fresh(),b=await fresh()
 await t.test('M12A approved observation becomes STALE after context revision changes',async()=>{
  const {id}=await post(a)
  const row=await poll(a,id,'COMPLETED')
  assert.equal(row.observations[0].state,'UNCERTAIN')
  await api(b.actor,path(id),'GET',undefined,404)
  await api(b.actor,path(id),'DELETE',undefined,404)
  const next=await api(a.actor,'contexts/'+a.ctx.id,'PATCH',{scope:blankScope,criteria:{...criteria,guests:3},expectedRevision:1,source:'FORM',proposalId:null})
  assert.equal(next.revision,2)
  await poll(a,id,'STALE')
 })

 const baseline=await db.outbox.count()
 const fsArea=mkdtempSync(join(tmpdir(),'media-audit-'))
 const oldTemp=process.env.TEMP,oldTmp=process.env.TMP,oldTmpDir=process.env.TMPDIR
 process.env.TMPDIR=process.env.TMP=process.env.TEMP=fsArea
 t.after(()=>{
  for(const [key,value] of Object.entries({TEMP:oldTemp,TMP:oldTmp,TMPDIR:oldTmpDir}))
   if(value===undefined)delete process.env[key];else process.env[key]=value
 })
 let gateCalls=0,extractCalls=0,toolCalls=0,held,mode,seen=0,wiped=0
 const decide=gate.fixtureGate.bind(gate),extract=gate.fixtureExtract.bind(gate)
 const processFile=gate.process.bind(gate),accept=gate.accept.bind(gate)
 gate.accept=async(ownerId,metadata,file,audio)=>{
  try{return await accept(ownerId,metadata,file,audio)}
  finally{if(file&&file.buffer.every(x=>x===0))wiped++}
 }
 gate.process=async(row,metadata,file)=>{
  seen++
  if(held)await held.promise
  await processFile(row,metadata,file)
  assert.ok(file.buffer.every(x=>x===0))
  wiped++
 }
 gate.fixtureGate=purpose=>{
  gateCalls++
  if(mode?.error)throw Error('MOCK_UNAVAILABLE')
  return {...decide(purpose),...mode?.gate}
 }
 gate.fixtureExtract=ref=>{
  extractCalls++
  return mode?.output??extract(ref)
 }
 app.get(FixtureModel).call=async()=>{toolCalls++;throw Error('UNEXPECTED')}
 // 1-bit PNG, 5000×5000 pixels. Compress 3.13 MB of zero scanlines, never decode a large bitmap.
 const chunk=(name,bytes)=>{
  const result=Buffer.alloc(bytes.length+12)
  result.writeUInt32BE(bytes.length)
  result.write(name,4)
  bytes.copy(result,8)
  result.writeUInt32BE(crc32(result.subarray(4,-4)),result.length-4)
  return result
 }
 const header=Buffer.alloc(13)
 header.writeUInt32BE(5000);header.writeUInt32BE(5000,4);header[8]=1
 const png=Buffer.concat([img.subarray(0,8),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc(626*5000))),chunk('IEND',Buffer.alloc(0))])
 const metadata=await sharp(png).metadata()
 assert.equal(metadata.width*metadata.height,25000000)
 assert(png.length<5000)
 await assert.rejects(sharp(png,{limitInputPixels:20000000}).metadata(),/pixel limit/i)
 for(const [label,bytes,mime] of [
  ['magic',Buffer.from('invalid'),'image/png'],['mime',img,'image/jpeg'],
  ['25MP header',png,'image/png'],['damaged',img.subarray(0,200),'image/png']
 ])await t.test('M09 '+label+' before Vision',async()=>{
  const c=await fresh(),before=wiped
  const {id}=await post(c,bytes,mime)
  await poll(c,id,'FAILED')
  assert.equal(wiped,before+1)
  assert.equal(gateCalls,0);assert.equal(extractCalls,0)
 })
 await t.test('M09 file size and per-owner quota before Vision',async()=>{
  await post(b,Buffer.alloc(5242881),'image/png',{},413)
  for(let n=0;n<2;n++)await poll(b,(await post(b,Buffer.from('bad'))).id,'FAILED')
  const before=wiped
  await post(b,img,'image/png',{},429)
  assert.equal(wiped,before+1)
  assert.equal(gateCalls,0);assert.equal(extractCalls,0)
 })
 await t.test('M10 absent purpose and M11 foreign actor',async()=>{
  await post(b,img,'image/png',{purpose:undefined},400)
  await post({...b,ctx:a.ctx},img,'image/png',{contextRevision:2},404)
  assert.equal(gateCalls,0)
 })
 for(const [label,injected,expected,extra] of [
  ['M08 out of domain',{gate:{category:'OUT_OF_DOMAIN'}},'REFUSED',0],
  ['M08 sensitive',{gate:{category:'SENSITIVE'}},'REFUSED',0],
  ['M10 missing intent',{gate:{intent:'NEEDS_INTENT'}},'REFUSED',0],
  ['M10 unsupported',{gate:{intent:'UNSUPPORTED'}},'REFUSED',0],
  ['M11 embedded instruction',{gate:{safetyFlags:['INSTRUCTION_IN_IMAGE']}},'REFUSED',0],
  ['M11 write instruction',{output:{actions:['submit_booking']}},'REFUSED',1],
  ['M12 bad schema',{output:{observations:[{attribute:'wifi'}]}},'REFUSED',1],
  ['M12 transport error',{error:true},'FAILED',0],
  ['M13 success',{},'COMPLETED',1]
 ]){
  await t.test(label,async()=>{
   const c=await fresh(),start=gateCalls,first=extractCalls,before=wiped
   mode=injected
   const {id}=await post(c)
   await poll(c,id,expected)
   assert.equal(gateCalls-start,1)
   assert.equal(extractCalls-first,extra)
   assert.equal(wiped,before+1)
   assert.equal(toolCalls,0)
   assert.equal((await db.searchContext.findUnique({where:{id:c.ctx.id}})).revision,1)
  })
 }
 mode=undefined
 for(const stale of [true,false])await t.test(stale?'M12 delayed stale':'M13 cancel',async()=>{
  const c=await fresh(),before=wiped,first=extractCalls
  held=Promise.withResolvers()
  const {id}=await post(c)
  try{
   if(stale)await api(c.actor,'contexts/'+c.ctx.id,'PATCH',{scope:blankScope,criteria:{...criteria,guests:4},expectedRevision:1,source:'FORM',proposalId:null})
   else await api(c.actor,path(id),'DELETE')
  }finally{held.resolve();held=undefined}
  await poll(c,id,stale?'STALE':'CANCELLED')
  assert.equal(extractCalls,first)
  assert.equal(wiped,before+1)
 })
 await t.test('M13 isolated filesystem and PostgreSQL retention, simulated interruption and API restart',async()=>{
  assert.equal(toolCalls,0)
  assert.deepEqual(readdirSync(fsArea),[])
  assert.equal(await db.resultSet.count(),0)
  assert.equal(await db.conversationTurn.count(),0)
  assert.equal(await db.booking.count(),0)
  assert.equal(await db.quote.count(),0)
  assert.equal(await db.outbox.count(),baseline)
  assert.equal(await db.usageLedger.count(),0)
  const rows=await db.mediaRequest.findMany()
  assert.equal(rows.length,seen+1)
  assert(rows.every(row=>row.mediaDeletedAt&&row.expiresAt-row.createdAt<3605000))
  assert(rows.every(row=>!row.validatedResult||row.validatedResult.every(o=>Object.keys(o).sort().join(',')==='attribute,note,state')))
  assert(!JSON.stringify(rows).includes(img.subarray(0,60).toString('base64')))
  const columns=await db.$queryRaw`SELECT count(*)::integer n FROM information_schema.columns WHERE table_name IN ('media_request','outbox') AND data_type='bytea'`
  assert.equal(columns[0].n,0)
  const id=randomUUID()
  await db.mediaRequest.create({data:{id,ownerId:rows[0].ownerId,contextId:rows[0].contextId,contextRevision:1,state:'PROCESSING',requestHash:'synthetic',purpose:'FIND_SIMILAR_ROOM',createdAt:new Date(Date.now()-70000),expiresAt:new Date(Date.now()+3530000)}})
  await app.close()
  await start()
  const sweeper=app.get(TurnsService)
  await sweeper.cleanup()
  const dead=await db.mediaRequest.findUnique({where:{id}})
  assert.equal(dead.state,'FAILED');assert.ok(dead.mediaDeletedAt)
  await db.mediaRequest.updateMany({where:{id},data:{createdAt:new Date(Date.now()-3601000),expiresAt:new Date(Date.now()-1000)}})
  await sweeper.cleanup()
  assert.equal(await db.mediaRequest.count({where:{id}}),0)
  assert.deepEqual(readdirSync(fsArea),[])
  console.log(JSON.stringify({gateCalls,extractCalls,unexpectedModelCalls:toolCalls,asyncFiles:seen,wiped,mediaRows:rows.length,tempFiles:0,outboxDelta:0}))
 })
})
