import test from 'node:test'
import assert from 'node:assert/strict'
import {Session} from '../src/core/session/session.ts'
import {Journal} from '../src/data/booking-journal.ts'
const ok=data=>Response.json({requestId:'fixture',data})
function fixture(){
 let uid='a'
 const vault=new Map(),calls=[]
 const port={stop(){},auth:async()=>{},signOut:async()=>{},uid:()=>uid,token:async()=>'',load:async k=>vault.get(k),save:async(k,v)=>v?vault.set(k,v):vault.delete(k),
   send:async(path,method,body,h)=>{
     if(path==='me')return ok({id:'owner',kind:'REGISTERED'})
     if(path.startsWith('booking-requests'))return Response.json({error:{code:'NOT_FOUND'}},{status:404})
     calls.push([path,body,h['Idempotency-Key']])
     assert.ok(vault.get('booking.a'))
     throw Error('network')
   }}
 return {port,vault,calls,swap:()=>{uid='b'}}
}
async function verified(port){const s=new Session(port);await s.identify();return new Journal(s)}
const create={key:'request-for-booking-001',operation:'CREATE_BOOKING',body:{quoteId:'q',contextRevision:1,acceptedPolicyVersion:1}}
test('offline before sending does not queue',async()=>{
 const {port,vault}=fixture()
 const journal=await verified(port)
 port.send=async()=>{throw Error('network')}
 await assert.rejects(journal.send(create),/network/)
 assert.equal(vault.size,0)
})
for(const intent of [create,{operation:'CREATE_QUOTE',key:'request-for-quote-0001',body:{roomId:'r',contextId:'c',contextRevision:1,stayId:null,expectedStayRevision:null}},{operation:'CANCEL_BOOKING',key:'request-for-cancel-0001',id:'id',body:{reason:null,expectedVersion:1}}]){
 test(intent.operation+' SDK loses UID before observer, same verified owner recovers without replay',async()=>{
   const {port,calls,vault}=fixture()
   const s=new Session(port)
   await s.identify()
   const old=new Journal(s)
   await assert.rejects(old.send(intent),/network/)
   assert.deepEqual(await old.read(),intent)
   vault.set('stays.v1.a','{}')
   vault.set('drafts.a','["stay"]')
   vault.set('draft.a.stay','private')
   const uid=port.uid
   port.uid=()=>undefined
   await assert.rejects(s.request('me'),/expired/)
   await assert.rejects(old.read(),/obsolete/)
   assert.equal(vault.has('stays.v1.a'),false)
   assert.equal(vault.has('draft.a.stay'),false)
   await s.bind(undefined)
   port.uid=uid
   await s.bind('a')
   await assert.rejects(new Journal(s).read(),/obsolete/)
   await s.identify()
   assert.deepEqual(await new Journal(s).read(),intent)
   assert.equal(calls.length,1)
   await s.logout()
   assert.equal(vault.has('booking.a'),false)
 })
 test(intent.operation+' direct SDK switch before observer purges previous owner',async()=>{
   const {port,vault,swap}=fixture()
   const s=new Session(port)
   await s.identify()
   await assert.rejects(new Journal(s).send(intent),/network/)
   swap()
   await assert.rejects(s.request('me'),/expired/)
   assert.equal(vault.has('booking.a'),false)
   await s.identify()
   assert.equal(await new Journal(s).read(),null)
 })
 test(intent.operation+' expiry isolates recovery until same UID verifies, logout purges',async()=>{
   const {port,calls,vault}=fixture()
   const session=new Session(port)
   await session.identify()
   const journal=new Journal(session)
   await assert.rejects(journal.send(intent),/network/)
   vault.set('stays.v1.a','{}')
   const original=port.send
   let attempts=0
   port.send=async()=>{attempts++;return Response.json({},{status:401})}
   await assert.rejects(intent.operation==='CREATE_QUOTE'?session.request('me'):journal.lookup(),/expired/)
   assert.equal(attempts,2)
   assert.equal(vault.has('stays.v1.a'),false)
   await assert.rejects(journal.read(),/obsolete/)
   assert.equal(vault.has('booking.a'),true)
   const fresh=new Session(port)
   await assert.rejects(new Journal(fresh).read(),/obsolete/)
   port.send=original
   await fresh.login(false,'','',null)
   assert.deepEqual(await new Journal(fresh).read(),intent)
   assert.equal(calls.length,1)
   await fresh.logout()
   assert.equal(vault.has('booking.a'),false)
 })
 if(intent.operation==='CREATE_QUOTE'){
   test('CREATE_QUOTE restart requires explicit exact resend, not booking lookup',async()=>{
     const {port,calls,vault}=fixture()
     await assert.rejects((await verified(port)).send(intent),/network/)
     const recovery=await verified(port)
     await assert.rejects(recovery.lookup(),/pending/)
     await assert.rejects(recovery.send({...intent,key:'different'},true),/pending/)
     await assert.rejects(recovery.send({...intent,body:{}},true),/pending/)
     assert.equal(calls.length,1)
     await assert.rejects(recovery.send(await recovery.read(),true),/network/)
     assert.deepEqual(calls[0],calls[1])
     port.send=async path=>ok(path==='me'?{id:'owner',kind:'REGISTERED'}:{id:'q',expiresAt:'later'})
     assert.equal((await recovery.send(intent,true)).id,'q')
     assert.equal(vault.has('booking.a'),false)
   })
   continue
 }
 test(intent.operation+' restart, lookup 404, explicit exact resend and ACK',async()=>{
   const {port,calls,vault}=fixture()
   await assert.rejects((await verified(port)).send(intent),/network/)
   const recovery=(await verified(port))
   await assert.rejects(recovery.lookup(),/NOT_FOUND/)
   await assert.rejects(recovery.send({...intent,key:'different'}),/pending/)
   await assert.rejects(recovery.send({...intent,body:{}},true),/pending/)
   assert.equal(calls.length,1)
   await assert.rejects(recovery.send(await recovery.read(),true),/network/)
   assert.deepEqual(calls[0],calls[1])
   port.send=async()=>ok({operation:intent.operation,key:intent.key,state:'SUCCEEDED',bookingId:'id'})
   assert.equal(await recovery.lookup(),'id')
   assert.equal(vault.has('booking.a'),false)
 })
}
test('late writes and changed UID never expose recovery',async()=>{
 const {port,vault,swap}=fixture()
 const session=new Session(port);await session.identify();const journal=new Journal(session)
 await assert.rejects(journal.send(create))
 swap()
 await session.bind('b')
 await assert.rejects(journal.read(),/obsolete/)
 assert.equal(vault.has('booking.a'),false)
 await session.identify();assert.equal(await new Journal(session).read(),null)
})
test('late successful ACK after UID change cannot clear another journal',async()=>{
  const {port,vault,swap}=fixture()
  const session=new Session(port)
  await session.identify()
  let release,started
  const waiting=new Promise(resolve=>{started=resolve})
  const send=port.send
  port.send=async(path,...args)=>path==='bookings'?new Promise(done=>{release=done;started()}):send(path,...args)
  const flight=new Journal(session).send(create)
  await waiting
  swap()
  await session.bind('b')
  vault.set('booking.b','newer')
  release(ok({id:'late',version:1}))
  await assert.rejects(flight,/obsolete/)
  assert.equal(vault.has('booking.a'),false)
  assert.equal(vault.get('booking.b'),'newer')
})
test('expired journal survives signed-out hydration but is purged on another UID',async()=>{
  const {port,vault,swap}=fixture()
  const session=new Session(port)
  await session.identify()
  const j=new Journal(session)
  await assert.rejects(j.send(create),/network/)
  const uid=port.uid
  const send=port.send
  port.send=async()=>Response.json({},{status:401})
  await assert.rejects(j.lookup(),/expired/)
  port.uid=()=>undefined
  const fresh=new Session(port)
  await fresh.bind(undefined)
  assert.equal(vault.has('booking.a'),true)
  await assert.rejects(new Journal(fresh).read(),/obsolete/)
  swap()
  port.uid=uid
  port.send=send
  await fresh.login(false,'','',null)
  assert.equal(vault.has('booking.a'),false)
  assert.equal(await new Journal(fresh).read(),null)
})

for(const other of [true,false])test('B05 expired chat retains only opaque lookup until logout or UID switch '+other,async()=>{
 const {port,vault,calls,swap}=fixture()
 const s=new Session(port)
 await s.identify()
 const key='draft.a.chatPending',uid=port.uid
 const turnId='00000000-0000-4000-8000-000000000001',contextId='00000000-0000-4000-8000-000000000002'
 await s.savePrivate('a',s.generation,key,JSON.stringify({turnId,contextId,text:'PRIVATE'}))
 await assert.rejects(s.savePrivate('a',s.generation,key,null,'other'),/obsolete/)
 port.uid=()=>undefined
 await assert.rejects(s.request('me'),/expired/)
 await s.bind(undefined)
 assert.deepEqual(JSON.parse(vault.get(key)),{turnId,contextId,lookupOnly:true})
 port.uid=uid
 if(other){swap();await s.bind(port.uid())}
 else{await s.bind('a');assert.equal(JSON.parse(vault.get(key)).lookupOnly,true);await s.logout()}
 assert.equal(vault.has(key),false)
 assert.equal(calls.length,0)
})
