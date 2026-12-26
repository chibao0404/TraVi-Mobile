import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'
import {transaction} from '../../dist/core/transaction.js'
import {transition} from '../../dist/modules/bookings/booking-lifecycle.js'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'

test('G1 scope, removal and history HTTP + Firebase + PostgreSQL', async t => {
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

  const {checkIn,checkOut}=await seedCatalog(db)
  const criteria={...draft,checkIn,checkOut,guests:1,budgetTotalVnd:null}
  const ownerId=(await call('me',A)).data.id
  const post=async(path,body,token=A,key=randomUUID())=>{
    const r=await call(path,token,'POST',body,{'Idempotency-Key':key})
    assert.ok(r.data,path+' '+r.code)
    return r.data
  }
  const context=(token=A,stayId=null,c=criteria)=>post('contexts',{criteria:c,scope:{...blankScope,stayId}},token)
  const ctx=await context(),foreign=await context(B)
  const set=await post('contexts/'+ctx.id+'/search',{expectedRevision:1,cursor:null,limit:20})
  const ids=set.items.map(i=>i.room.id).slice(0,3)
  assert.equal(ids.length,3)
  const create=label=>post('stays',{contextId:ctx.id,contextRevision:1,resultSetId:set.resultSetId,candidateRoomIds:ids,label})
  const x=await create('X'),y=await create('Y')
  const watch=stayId=>db.weatherWatch.create({data:{id:randomUUID(),ownerId,lineageId:stayId,targetType:'STAY',stayId,targetRevision:1,optIn:true,state:'ACTIVE',ruleVersion:'fixture',lastEvaluation:'NONE'}})
  const wx=await watch(x.id),wy=await watch(y.id)
  const detail=id=>db.stay.findUniqueOrThrow({where:{id},include:{stayCandidate:{orderBy:{position:'asc'}}}})
  const readWatch=id=>db.weatherWatch.findUniqueOrThrow({where:{id}})
  const patch=(row,list,extra={},token=A)=>call('stays/'+row.id,token,'PATCH',{contextId:ctx.id,contextRevision:1,expectedRevision:row.revision,label:row.label,resultSetId:null,candidateRoomIds:list,...extra})
  const keep=ids.slice(1)
  const before=await detail(y.id)
  for(const list of [[],[ids[0],ids[0]],keep.slice().reverse(),[randomUUID()],ids.slice().reverse()])
    assert.equal((await patch(y,list)).status,400)
  assert.equal((await patch(y,keep,{label:'mixed'})).status,400)
  assert.equal((await patch(y,keep,{contextId:foreign.id},B)).status,404)
  assert.equal((await patch(y,keep,{},G)).status,403)
  assert.equal((await patch(y,keep,{contextRevision:2})).code,'CONTEXT_STALE')
  const changed=await context(A,y.id,{...criteria,budgetTotalVnd:3000000})
  assert.equal((await patch(y,keep,{contextId:changed.id})).status,400)
  assert.deepEqual(await detail(y.id),before)
  const results=await Promise.all([patch(y,keep),patch(y,keep,{contextId:(await context()).id})])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const two=await detail(y.id)
  assert.equal(two.revision,2)
  assert.deepEqual(two.stayCandidate,before.stayCandidate.slice(1).map((v,i)=>({...v,position:i+1})))
  assert.equal((await readWatch(wy.id)).targetRevision,2)
  assert.equal((await patch(two,keep)).data.revision,2)
  const edited=(await patch(two,keep,{contextId:changed.id})).data
  assert.equal(edited.candidatesNeedRefresh,true)
  const collision=await db.outbox.create({data:{id:randomUUID(),aggregateId:y.id,aggregateVersion:4,eventType:'STAY_UPDATED',payload:{}}})
  const old=await detail(y.id),oldWatch=await readWatch(wy.id)
  const last=keep.slice(1)
  assert.ok((await patch(edited,last,{contextId:changed.id})).status>=400)
  assert.deepEqual(await detail(y.id),old)
  assert.deepEqual(await readWatch(wy.id),oldWatch)
  await db.outbox.delete({where:{id:collision.id}})
  const one=(await patch(edited,last,{contextId:changed.id})).data
  assert.equal(one.revision,4)
  assert.equal(one.candidatesNeedRefresh,true)
  assert.equal((await detail(y.id)).stayCandidate[0].checkedAt,null)
  console.log('Y: 3->2 CAS 200/409, rollback, 2->1 stale, revision 4')
  const linked=await context(A,x.id)
  const offer=(c,roomId=ids[0])=>({roomId,contextId:c.id,contextRevision:c.revision,stayId:c.scope.stayId,expectedStayRevision:c.scope.stayId?1:null})
  const book=async c=>{
    const q=await post('quotes',offer(c))
    assert.equal(q.stayId,c.scope.stayId)
    const body={quoteId:q.id,contextRevision:1,acceptedPolicyVersion:q.policy.version},key=randomUUID()
    const b=await post('bookings',body,A,key)
    assert.deepEqual(await post('bookings',body,A,key),b)
    await transaction(db,tx=>transition(tx,b.id,1,'AUTO_CONFIRM'))
    return db.booking.findUniqueOrThrow({where:{id:b.id}})
  }
  const b1=await book(linked)
  assert.equal(b1.stayId,x.id)
  for(const id of ids)assert.equal((await call('quotes',A,'POST',offer(linked,id),{'Idempotency-Key':randomUUID()})).code,'ACTIVE_BOOKING_EXISTS')
  const b2=await book(await context())
  assert.equal(b2.stayId,null)
  const stock=()=>db.inventoryDay.findMany({where:{roomId:ids[0]},orderBy:{date:'asc'}})
  const inventory=await stock(),bookingWatch=await readWatch(wx.id)
  assert.deepEqual(inventory.map(d=>[d.held,d.confirmed]),[[0,2],[0,2]])
  assert.equal(bookingWatch.targetType,'BOOKING')
  const latest=await detail(x.id)
  const active=(await patch(latest,keep)).data
  assert.equal(active.linkedBookingId,b1.id)
  assert.deepEqual(await stock(),inventory)
  assert.deepEqual(await readWatch(wx.id),bookingWatch)
  assert.deepEqual(await db.booking.findUnique({where:{id:b1.id}}),b1)
  await post('bookings/'+b1.id+'/cancel',{expectedVersion:b1.version,reason:null})
  const terminal=(await patch(await detail(x.id),last)).data
  assert.equal(terminal.linkedBookingId,b1.id)
  assert.equal((await call('stays/'+x.id,A,'DELETE',{expectedRevision:terminal.revision},{'Idempotency-Key':randomUUID()})).code,'STAY_HAS_BOOKING')
  assert.equal(await db.booking.count({where:{stayId:x.id}}),1)
  assert.equal(await db.booking.count({where:{stayId:y.id}}),0)
  console.log('X: linked active=1, independent null/null, 2 nights confirmed=2 each, replay unchanged, active + terminal removal protected history')
})
