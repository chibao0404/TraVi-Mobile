import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { getApp } from 'firebase-admin/app'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'

test('SL01 isolated HTTP + Firebase + PostgreSQL', async t => {
  const url = new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
  const db=openDatabase(url.href), app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const auth=async(body,action='signUp')=>{
    const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=fixture-local',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,returnSecureToken:true})})
    return r.json()
  }
  async function call(path,token,method='GET',body,headers={}){
    const r=await fetch(await app.getUrl()+'/api/v1/'+path,{method,headers:{'Content-Type':'application/json',
      ...(token?{Authorization:'Bearer '+token}:{}),...headers},body:JSON.stringify(body)})
    const j=await r.json()
    return {status:r.status,data:j.data,code:j.error?.code}
  }
  const credentials={email:randomUUID()+'@example.test',password:randomUUID()}
  const guest=await auth({}), a=await auth(credentials), b=await auth({...credentials,email:randomUUID()+'@example.test'})
  const A=a.idToken,B=b.idToken,G=guest.idToken
  const draft={criteria:{sort:'RELEVANCE',locationId:null,checkIn:null,checkOut:null,guests:2,budgetTotalVnd:null,mandatory:[],preferences:[]},
    scope:{stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null}}
  await t.test('E01.01 public catalog and guest deny',async()=>{
    assert.equal((await call('locations')).status,200)
    assert.equal((await call('me',G)).data.kind,'GUEST')
    const before=await db.stay.count()
    assert.equal((await call('stays',G,'POST',{})).status,403)
    assert.equal(await db.stay.count(),before)
  })
  await t.test('E01.02 existing sign-in and guest upgrade preserve correct principal',async()=>{
    const existing=await auth(credentials,'signInWithPassword')
    assert.ok(existing.idToken)
    assert.equal((await call('me',existing.idToken)).data.id,(await call('me',A)).data.id)
    const prior=(await call('me',G)).data.id
    const linkedCredentials={email:randomUUID()+'@example.test',password:randomUUID()}
    const link=await auth({idToken:G,...linkedCredentials},'update')
    assert.ok(link.idToken)
    const admin=getAuth(getApp('sl01'))
    const linkStatus=await admin.verifyIdToken(link.idToken).then(c=>c.firebase.sign_in_provider,e=>e.code)
    console.log('link status',linkStatus)
    const verified=await auth(linkedCredentials,'signInWithPassword')
    assert.equal(verified.localId,guest.localId)
    const upgraded=await call('me',verified.idToken)
    assert.equal(upgraded.status,200)
    assert.equal(upgraded.data.kind,'REGISTERED')
    assert.equal(upgraded.data.id,prior)
    assert.equal((await call('me',G)).status,401)
  })
  await t.test('E01.03 invalid credentials and spoofed fields',async()=>{
    assert.ok(!(await auth({...credentials,password:randomUUID()},'signInWithPassword')).idToken)
    assert.equal((await call('me','invalid')).status,401)
    assert.equal((await call('contexts',A,'POST',{...draft,ownerId:randomUUID()})).status,400)
  })
  const owner=(await call('me',A)).data,other=(await call('me',B)).data
  assert.equal(owner.kind,'REGISTERED')
  const initial=await call('contexts',A,'POST',draft)
  assert.equal(initial.status,201)
  const path='contexts/'+initial.data.id
  const patch={...draft,source:'FORM',proposalId:null,expectedRevision:1}
  await t.test('E01.02 parallel CAS and explicit reapply',async()=>{
    const writes=await Promise.all([3,4].map(guests=>call(path,A,'PATCH',{...patch,criteria:{...draft.criteria,guests}})))
    assert.deepEqual(writes.map(x=>x.status).sort(),[200,409])
    assert.equal(writes.find(x=>x.status===409).code,'CONTEXT_STALE')
    assert.equal((await call(path,A)).data.revision,2)
    assert.equal((await call(path,A,'PATCH',{...patch,expectedRevision:2})).data.revision,3)
    assert.equal((await call(path,A,'PATCH',{...patch,expectedRevision:3,criteria:{...draft.criteria,checkIn:'2027-02-30'}})).status,400)
  })
  await t.test('E01.05 foreign context, booking URL and scope',async()=>{
    const [hotel,location,room,policy,quote,booking]=Array.from({length:6},()=>randomUUID())
    await db.$executeRaw`INSERT INTO location VALUES (${location}::uuid,'fixture','Asia/Ho_Chi_Minh',11,108)`
    await db.$executeRaw`INSERT INTO hotel(id,location_id,name,address,check_in_time,check_out_time) VALUES (${hotel}::uuid,${location}::uuid,'fixture','fixture','14:00','12:00')`
    await db.$executeRaw`INSERT INTO policy VALUES (${policy}::uuid,1,'fixture',true,true,'12:00')`
    await db.$executeRaw`INSERT INTO room_type(id,hotel_id,name,capacity,policy_id,policy_version) VALUES (${room}::uuid,${hotel}::uuid,'fixture',2,${policy}::uuid,1)`
    await db.$executeRaw`INSERT INTO quote(id,owner_id,context_revision,room_id,room_version,check_in,check_out,guests,total_vnd,policy_id,policy_version,criteria_snapshot,policy_snapshot,issued_at,expires_at)
      VALUES (${quote}::uuid,${owner.id}::uuid,1,${room}::uuid,1,current_date,current_date+1,1,0,${policy}::uuid,1,'{}','{}',now(),now()+interval '5 minutes')`
    await db.$executeRaw`INSERT INTO booking(id,owner_id,quote_id,room_id,status,check_in,check_out,guests,total_vnd,criteria_snapshot,policy_snapshot,price_snapshot)
      VALUES (${booking}::uuid,${owner.id}::uuid,${quote}::uuid,${room}::uuid,'CONFIRMED',current_date,current_date+1,1,0,'{}','{}','{}')`
    for(const r of [await call(path,B),await call(path,B,'PATCH',patch),await call('bookings/'+booking,B),
      await call('contexts',B,'POST',{...draft,scope:{...draft.scope,bookingId:booking}})]){
      assert.deepEqual(r,{status:404,code:'NOT_FOUND',data:undefined})
    }
  })
  await t.test('E01.06 detach capability and rebound device',async()=>{
    const token=randomUUID(),id=randomUUID(),second=randomUUID()
    for(const installationId of [id,second])await db.deviceBinding.create({data:{installationId,ownerId:owner.id,bindingVersion:1,
      expoPushToken:randomUUID(),detachTokenHash:createHash('sha256').update(token).digest('hex'),platform:'ANDROID',
      permission:'GRANTED',appBuild:'fixture',projectId:randomUUID(),leaseExpiresAt:new Date(Date.now()+60000)}})
    const detach=(uid,cap=token)=>call('devices/'+id,uid,'DELETE',{bindingVersion:1},uid?{}:{'X-Device-Detach-Token':cap})
    assert.equal((await detach(B)).status,404)
    assert.equal((await detach(null,'invalid')).status,404)
    assert.equal((await detach(null)).data.ok,true)
    await db.deviceBinding.update({where:{installationId:id},data:{active:true,ownerId:other.id,bindingVersion:2}})
    assert.equal((await detach(null)).status,409)
    assert.equal(await db.deviceBinding.count({where:{active:true,installationId:{in:[id,second]}}}),2)
    assert.equal((await call('devices/'+second,A,'DELETE',{bindingVersion:1})).data.ok,true)
  })
  await t.test('E01.04 revoked token rejected',async()=>{
    await new Promise(r=>setTimeout(r,1100))
    await getAuth(getApp('sl01')).revokeRefreshTokens(b.localId)
    assert.equal((await call('me',B)).status,401)
  })
  await t.test('E01.04 disabled identity rejected',async()=>{
    await getAuth(getApp('sl01')).updateUser(a.localId,{disabled:true})
    assert.equal((await call('me',A)).status,401)
  })
})
