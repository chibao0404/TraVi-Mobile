import test from 'node:test'
import assert from 'node:assert/strict'
import {Session} from './src/sl01/session.ts'
import {Journal} from './src/sl04/journal.ts'
const ok=data=>Response.json({requestId:'fixture',data})
function fixture(){
 let uid='a'
 const vault=new Map(),calls=[]
 const port={uid:()=>uid,token:async()=>'',load:async k=>vault.get(k),save:async(k,v)=>v?vault.set(k,v):vault.delete(k),
   send:async(path,method,body,h)=>{
     if(path==='me')return ok({})
     if(path.startsWith('booking-requests'))return Response.json({error:{code:'NOT_FOUND'}},{status:404})
     calls.push([path,body,h['Idempotency-Key']])
     assert.ok(vault.get('booking.a'))
     throw Error('network')
   }}
 return {port,vault,calls,swap:()=>{uid='b'}}
}
const create={key:'request-for-booking-001',operation:'CREATE_BOOKING',body:{quoteId:'q',contextRevision:1,acceptedPolicyVersion:1}}
test('offline before sending does not queue',async()=>{
 const {port,vault}=fixture()
 port.send=async()=>{throw Error('network')}
 await assert.rejects(new Journal(new Session(port)).send(create),/network/)
 assert.equal(vault.size,0)
})
for(const intent of [create,{operation:'CANCEL_BOOKING',key:'request-for-cancel-0001',id:'id',body:{reason:null,expectedVersion:1}}]){
 test(intent.operation+' restart, lookup 404, explicit exact resend and ACK',async()=>{
   const {port,calls,vault}=fixture()
   await assert.rejects(new Journal(new Session(port)).send(intent),/network/)
   const recovery=new Journal(new Session(port))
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
 const session=new Session(port),journal=new Journal(session)
 await assert.rejects(journal.send(create))
 swap()
 await session.bind('b')
 await assert.rejects(journal.read(),/obsolete/)
 assert.equal(vault.has('booking.a'),false)
 assert.equal(await new Journal(session).read(),null)
})
