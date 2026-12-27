import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
import {blankScope} from '../../../mobile/src/core/session/session.ts'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'

test('SL04 independent HTTP servers and database pools',async t=>{
 const url=new URL(process.env.DATABASE_URL)
 assert.equal(url.hostname,'127.0.0.1')
 assert.equal(url.pathname,'/ie307_sl00_test')
 const db=openDatabase(url.href),other=openDatabase(url.href)
 const users=await Promise.all(['REGISTERED','REGISTERED','GUEST'].map(kind=>db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}})))
 const apps=await Promise.all([db,other].map(async pool=>{
   const app=await createApp(pool)
   t.mock.method(app.get(Identity),'verify',h=>users[+h])
   await app.listen(0,'127.0.0.1')
   return app
 }))
 t.after(async()=>{for(const a of apps)await a.close();await db.$disconnect();await other.$disconnect()})
 const call=async(path,body,key=randomUUID(),u=0,i=u%2)=>{
   const res=await fetch(await apps[i].getUrl()+'/api/v1/'+path,{method:body?'POST':'GET',headers:{authorization:String(u),'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})
   return {status:res.status,...await res.json()}
 }
 const {checkIn,checkOut}=await seedCatalog(db)
 const criteria={...draft,checkIn,checkOut,guests:1,budgetTotalVnd:null}
 const contexts=await Promise.all([0,1].map(async u=>(await call('contexts',{criteria,scope:blankScope},randomUUID(),u)).data))
 const room=await db.roomType.findFirstOrThrow({where:{hotel:{locationId:draft.locationId},policy:{cancelConfirmed:true}}})
 const roomId=room.id
 const input=(u=0)=>({contextId:contexts[u].id,contextRevision:1,roomId,stayId:null,expectedStayRevision:null})
 const key=randomUUID()
 const first=await call('quotes',input(),key)
 assert.equal(first.status,201,JSON.stringify(first))

 const {transaction}=await import('../../dist/core/transaction.js')
 const {transition}=await import('../../dist/modules/bookings/booking-lifecycle.js')
 const order=q=>({quoteId:q.id,contextRevision:1,acceptedPolicyVersion:q.policy.version})
 const offer=async(u=0,extra={})=>{
   const r=await call('quotes',{...input(u),...extra},randomUUID(),u)
   assert.equal(r.status,201,JSON.stringify(r))
   return r.data
 }
 const stock=async(held,confirmed=0)=>{
   const days=await db.inventoryDay.findMany({where:{roomId}})
   assert.equal(days.length,2)
   days.forEach(d=>assert.deepEqual([d.held,d.confirmed],[held,confirmed]))
 }
 const worker=(id,mode='AUTO_CONFIRM',pool=other)=>transaction(pool,tx=>transition(tx,id,1,mode))
 const cancel=(id,version=1,k=randomUUID(),u=0)=>call('bookings/'+id+'/cancel',{expectedVersion:version,reason:null},k,u)
 await t.test('quote TTL, owner, price, strict bodies and idempotency',async()=>{
   const q=first.data
   assert.equal(Date.parse(q.expiresAt)-Date.parse(q.issuedAt),300000)
   assert.equal(q.price.totalVnd,q.price.nights.reduce((s,n)=>s+n.totalVnd,0))
   assert.equal(q.holdsInventory,'NO')
   assert.deepEqual(await call('quotes',input(),key),first)
   assert.equal((await call('quotes',input(),randomUUID(),2)).status,403)
   assert.equal((await call('quotes',{...input(),total:1})).status,400)
   assert.equal((await call('quotes',input(),randomUUID(),1)).status,404)
   assert.equal((await call('quotes/'+q.id,undefined,key,1)).status,404)
   assert.equal((await call('bookings',order(q),key,1)).status,404)
   assert.equal((await call('bookings',{...order(q),contextRevision:2})).error.code,'CONTEXT_STALE')
   assert.equal((await call('bookings',{...order(q),acceptedPolicyVersion:99})).error.code,'QUOTE_CHANGED')
   await stock(0)
 })
 await t.test('DB04 rate invalidation and expiry after blocking lock',async()=>{
   await db.rateDay.updateMany({where:{roomId},data:{version:{increment:1}}})
   assert.equal((await call('bookings',order(first.data))).error.code,'QUOTE_CHANGED')
   const q=await offer()
   await db.$executeRaw`UPDATE quote SET issued_at=now()-interval '298 seconds',expires_at=now()+interval '2 seconds' WHERE id=${q.id}::uuid`
   let pending
   await other.$transaction(async tx=>{
     await tx.$queryRaw`SELECT date FROM inventory_day WHERE room_id=${roomId}::uuid ORDER BY date FOR UPDATE`
     pending=call('bookings',order(q))
     let waiter
     for(let i=0;i<80;i++){
       await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`
       ;[waiter]=await tx.$queryRaw`SELECT pid FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))
         AND wait_event_type='Lock' AND query LIKE '%inventory_day%' AND query LIKE '%FOR UPDATE%'
         AND clock_timestamp()<(SELECT expires_at FROM quote WHERE id=${q.id}::uuid)`
       if(waiter)break
       await new Promise(r=>setTimeout(r,15))
     }
     assert.ok(waiter,'writer blocked before expiry')
     await tx.$queryRaw`SELECT pg_sleep(GREATEST(0,extract(epoch FROM expires_at-clock_timestamp()))::float8+0.05)::text FROM quote WHERE id=${q.id}::uuid`
     const [still]=await tx.$queryRaw`SELECT pg_backend_pid()=ANY(pg_blocking_pids(${waiter.pid}::int)) AS waiting`
     assert.equal(still.waiting,true)
   })
   assert.equal((await pending).error.code,'QUOTE_EXPIRED')
   assert.equal(await db.booking.count({where:{quoteId:q.id}}),0)
   await stock(0)
 })
 await t.test('DB05 unavailable last night rolls back first night and key',async()=>{
   const q=await offer(),k=randomUUID()
   const where={roomId,date:new Date(Date.parse(checkOut)-86400000)}
   await db.inventoryDay.updateMany({where,data:{held:3}})
   assert.equal((await call('bookings',order(q),k)).error.code,'AVAILABILITY_CHANGED')
   assert.equal(await db.requestKey.count({where:{key:k}}),0)
   assert.equal(await db.booking.count({where:{quoteId:q.id}}),0)
   await db.inventoryDay.updateMany({where,data:{held:0}})
   await stock(0)
 })
 const overlap=async(hold,launch)=>{
   let concurrent
   await db.$transaction(async tx=>{
     await hold(tx)
     concurrent=launch()
     // Both HTTP writers must have reached PostgreSQL before releasing the barrier.
     for(let i=0;i<100;i++){
       const blocked=await tx.$queryRaw`SELECT pid FROM pg_stat_activity WHERE datname=current_database()
         AND wait_event_type='Lock' AND pid<>pg_backend_pid()`
       if(blocked.length===2)return
       await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`
       await new Promise(r=>setTimeout(r,25))
     }
     assert.fail('writers did not overlap')
   })
   return concurrent
 }
 const stockBarrier=tx=>tx.$queryRaw`SELECT id FROM room_type WHERE id=${roomId}::uuid FOR UPDATE`
 const bookingBarrier=id=>tx=>tx.$queryRaw`SELECT id FROM booking WHERE id=${id}::uuid FOR UPDATE`
 await t.test('DB01 independent owners contend for capacity one',async()=>{
   await db.inventoryDay.updateMany({where:{roomId},data:{capacity:1}})
   const quotes=await Promise.all([offer(),offer(1)])
   const race=await overlap(stockBarrier,()=>Promise.all(quotes.map((q,u)=>call('bookings',order(q),randomUUID(),u))))
   assert.deepEqual(race.map(r=>r.status).sort(),[201,409],JSON.stringify(race))
   assert.equal(race.find(r=>r.status===409).error.code,'AVAILABILITY_CHANGED')
   const result=race.find(r=>r.status===201)
   await stock(1)
   await worker(result.data.id,'AUTO_REJECT')
   await stock(0)
 })
 await t.test('DB02–03 concurrent duplicate, lookup, distinct key, replay after confirm, cancel twice',async()=>{
   const q=await offer(),k=randomUUID(),body=order(q)
   const [one,two]=await overlap(stockBarrier,()=>Promise.all([call('bookings',body,k),call('bookings',body,k,0,1)]))
   assert.equal(one.status,201,JSON.stringify(one))
   assert.deepEqual(one,two)
   const {id}=one.data
   assert.equal(Date.parse(one.data.pendingExpiresAt)-Date.parse(one.data.createdAt),600000)
   await stock(1)
   const path='booking-requests/'+k+'?operation=CREATE_BOOKING'
   assert.equal((await call(path)).data.bookingId,id)
   assert.equal((await call(path,undefined,k,1)).status,404)
   assert.equal((await call('bookings',order(first.data),k)).error.code,'IDEMPOTENCY_CONFLICT')
   assert.equal((await call('bookings',body)).error.code,'QUOTE_USED')
   assert.equal(await db.outbox.count({where:{aggregateId:id}}),1)
   await worker(id);await worker(id)
   await stock(0,1)
   assert.deepEqual(await call('bookings',body,k),one)
   assert.equal((await cancel(id)).error.code,'VERSION_STALE')
   assert.equal((await cancel(id,2,k,1)).status,404)
   const undo=await cancel(id,2,k)
   assert.equal(undo.data.status,'CANCELLED')
   assert.deepEqual(await cancel(id,2,k),undo)
   assert.equal((await call(path.replace('CREATE','CANCEL'))).data.bookingId,id)
   assert.equal((await cancel(id,3)).error.code,'CANCEL_NOT_ALLOWED')
   await stock(0)
 })
 await t.test('DB06 and DB07 cancel/confirm and confirm/sweep races',async()=>{
   const create=async()=> (await call('bookings',order(await offer()))).data.id
   const id=await create()
   await overlap(bookingBarrier(id),()=>Promise.all([cancel(id),worker(id)]))
   const row=(await call('bookings/'+id)).data
   assert.equal(row.version,2)
   if(row.status==='CONFIRMED')assert.equal((await cancel(id,2)).status,200)
   else assert.equal(row.status,'CANCELLED')
   await stock(0)
   const late=await create()
   await worker(late,'MANUAL_TIMEOUT')
   await stock(1)
   await db.booking.update({where:{id:late},data:{pendingExpiresAt:new Date(0)}})
   await overlap(bookingBarrier(late),()=>Promise.all([worker(late),worker(late,'MANUAL_TIMEOUT',db)]))
   assert.equal((await call('bookings/'+late)).data.status,'REJECTED')
   await stock(0)
 })
 await t.test('strict confirmed denial, immutable snapshot, owner cursor',async()=>{
   const strict=await db.roomType.findFirstOrThrow({where:{policy:{cancelConfirmed:false},hotel:{locationId:draft.locationId}}})
   const q=await offer(0,{roomId:strict.id})
   const b=(await call('bookings',order(q))).data
   assert.equal(b.cancelAllowed,true)
   assert.match(b.checkInAt,/^\d{4}-\d\d-\d\dT\d\d:\d\d:00.000Z$/);assert.ok(Date.parse(b.checkInAt)<Date.parse(b.checkOutAt))
   // The guest keeps the names of a room that stopped being sold.
   await db.roomType.update({where:{id:b.roomId},data:{active:false}})
   const kept=(await call('bookings/'+b.id)).data.room;await db.roomType.update({where:{id:b.roomId},data:{active:true}})
   assert.ok(kept.name&&kept.hotelName);assert.deepEqual(kept,b.room)
   await worker(b.id)
   assert.equal((await cancel(b.id,2)).error.code,'CANCEL_NOT_ALLOWED')
   const row=(await call('bookings/'+b.id)).data
   assert.equal(row.cancelAllowed,false)
   assert.deepEqual(row.price,q.price)
   const page=(await call('bookings?limit=1')).data
   assert.equal(page.items[0].id,b.id)
   assert.ok(page.nextCursor)
   assert.equal((await call('bookings?cursor='+page.nextCursor,undefined,key,1)).status,400)
   assert.equal((await call('bookings/'+b.id,undefined,key,1)).status,404)
 })
 await t.test('stay guard and watch handover, failed outbox rolls back cancellation',async()=>{
   const ownerId=users[0].id,stayId=randomUUID()
   await db.stay.create({data:{ownerId,id:stayId,label:'SL04',criteria,stayCandidate:{create:{roomId,position:1,checkedAt:new Date()}}}})
   const watch=await db.weatherWatch.create({data:{id:randomUUID(),ownerId,lineageId:stayId,targetType:'STAY',stayId,targetRevision:1,optIn:true,state:'ACTIVE',ruleVersion:'fixture',lastEvaluation:'NONE'}})
   const forecastId=randomUUID(),installationId=randomUUID()
   await db.forecastSnapshot.create({data:{id:forecastId,locationId:criteria.locationId,source:'FIXTURE',fetchedAt:new Date(),timezone:'Asia/Ho_Chi_Minh',days:[],expiresAt:new Date(Date.now()+60000)}})
   await db.deviceBinding.create({data:{installationId,ownerId,bindingVersion:1,expoPushToken:randomUUID(),detachTokenHash:randomUUID(),platform:'ANDROID',permission:'GRANTED',appBuild:'test',projectId:randomUUID(),leaseExpiresAt:new Date()}})
   const item=await db.notification.create({data:{id:randomUUID(),ownerId,watchId:watch.id,watchRevision:1,targetRevision:1,targetType:'STAY',targetId:stayId,forecastId,fingerprint:randomUUID(),affectedDates:[],title:'test',body:'test',actions:[]}})
   const attempt=await db.deliveryAttempt.create({data:{id:randomUUID(),installationId,eventId:item.id,bindingVersion:1,state:'READY'}})
   const link={stayId,expectedStayRevision:1}
   assert.equal((await call('quotes',{...input(),...link,expectedStayRevision:2})).error.code,'VERSION_STALE')
   const a=await offer(0,link),b=await offer(0,link)
   const booking=(await call('bookings',order(a))).data
   assert.equal(booking.watchId,watch.id)
   assert.equal((await db.deliveryAttempt.findUnique({where:{id:attempt.id}})).state,'SUPPRESSED')
   assert.equal((await call('bookings',order(b))).error.code,'ACTIVE_BOOKING_EXISTS')
   const id=booking.id
   const read=()=>db.weatherWatch.findUnique({where:{id:watch.id}})
   assert.deepEqual([(await read()).bookingId,(await read()).optIn],[id,true])
   const collision=await db.outbox.create({data:{id:randomUUID(),aggregateId:id,aggregateVersion:2,eventType:'booking.changed',payload:{}}})
   const k=randomUUID()
   assert.equal((await cancel(id,1,k)).status,503)
   await stock(1)
   assert.equal(await db.requestKey.count({where:{key:k}}),0)
   assert.equal((await read()).state,'ACTIVE')
   await db.outbox.delete({where:{id:collision.id}})
   assert.equal((await cancel(id,1,k)).data.status,'CANCELLED')
   assert.equal((await read()).state,'STOPPED')
   const again=(await call('bookings',order(await offer(0,link)))).data
   assert.ok(again.id!==id)
   assert.equal((await read()).optIn,false)
   await worker(again.id,'AUTO_REJECT')
   await stock(0)
 })
 await t.test('crash after enqueue, lease recovery, duplicate guard and real pg-boss resolution',async()=>{
   const {dispatch,consume,startJobs}=await import('../../dist/modules/bookings/booking-jobs.js')
   const {PgBoss}=await import('pg-boss')
   const id=(await call('bookings',order(await offer()))).data.id
   const where={aggregateId:id,eventType:'booking.created'}
   const e=await db.outbox.findFirstOrThrow({where})
   const sender=new PgBoss({connectionString:url.href})
   await sender.start()
   try{
     await sender.createQueue('booking.resolve')
     await sender.createQueue('booking.changed')
     await assert.rejects(dispatch(db,async(name,data)=>{
       const queued=await sender.send(name,data)
       assert.ok(queued)
       if(data.eventId===e.id)throw Error('crash after enqueue')
       return queued
     }),/crash after enqueue/)
   }finally{await sender.stop()}
   assert.equal((await db.outbox.findFirstOrThrow({where})).dispatchedAt,null)
   await db.outbox.updateMany({where:{dispatchedAt:null},data:{leaseUntil:new Date(0)}})
   const boss=new PgBoss({connectionString:url.href})
   await boss.start()
   const stop=await startJobs(db,boss,'AUTO_CONFIRM')
   try{
     for(let i=0;i<40;i++){
       if((await db.booking.findUnique({where:{id}})).status==='CONFIRMED')break
       await new Promise(r=>setTimeout(r,350))
     }
     await stock(0,1)
     await consume(other,{eventId:e.id,version:1},'AUTO_REJECT')
     await stock(0,1)
     assert.ok((await db.outbox.findFirstOrThrow({where})).dispatchedAt)
     await cancel(id,2)
     await stock(0)
   }finally{stop();await boss.stop()}
 })
 await t.test('lost committed HTTP responses: journal, lookup and exact replay on both operations',async()=>{
   const {Session}=await import('../../../mobile/src/core/session/session.ts')
   const {Journal}=await import('../../../mobile/src/data/booking-journal.ts')
   const vault=new Map(),posts=[]
   const port={uid:()=>users[0].firebaseUid,token:async()=>'',stop(){},
     load:async k=>vault.get(k),save:async(k,v)=>v?vault.set(k,v):vault.delete(k),
     send:async(path,method,body,h)=>{
       const response=await fetch(await apps[0].getUrl()+'/api/v1/'+path,{method,body,headers:{authorization:'0','Content-Type':'application/json','Idempotency-Key':h['Idempotency-Key']??''}})
       if(method==='POST'){
         assert.ok(response.ok)
         posts.push(path)
         // Discard HTTP acknowledgement before it reaches Session, only after commit.
         await response.body.cancel()
         throw Error('network')
       }
       return response
     }}
   const session=new Session(port)
   await session.identify()
   const j=new Journal(session),q=await offer()
   const lost=async(intent,path)=>{
     const before=posts.length
     await assert.rejects(j.send(intent),/network/)
     assert.deepEqual(await j.read(),intent)
     const id=await j.lookup()
     assert.equal(posts.length,before+1)
     assert.equal(await j.read(),null)
     const replay=await call(path,intent.body,intent.key)
     assert.equal(replay.data.id,id)
     return id
   }
   const id=await lost({operation:'CREATE_BOOKING',key:randomUUID(),body:order(q)},'bookings')
   assert.equal(await db.booking.count({where:{quoteId:q.id}}),1)
   await stock(1)
   await lost({operation:'CANCEL_BOOKING',key:randomUUID(),id,body:{expectedVersion:1,reason:null}},'bookings/'+id+'/cancel')
   await stock(0)
   assert.equal(await db.bookingNight.count({where:{bookingId:id,allocation:'RELEASED'}}),2)
   assert.equal((await db.booking.findUnique({where:{id}})).version,2)
 })
 for(const mode of ['AUTO_REJECT','MANUAL_TIMEOUT'])await t.test('real pg-boss '+mode,async()=>{
   const {startJobs}=await import('../../dist/modules/bookings/booking-jobs.js')
   const {PgBoss}=await import('pg-boss')
   const boss=new PgBoss({connectionString:url.href})
   await boss.start()
   const stop=await startJobs(db,boss,mode)
   try{
     const id=(await call('bookings',order(await offer()))).data.id
     const event=await db.outbox.findFirstOrThrow({where:{aggregateId:id}})
     async function until(check){
       for(let i=0;i<100;i++){if(await check())return;await new Promise(r=>setTimeout(r,250))}
       assert.fail('worker deadline '+mode)
     }
     const read=()=>db.booking.findUniqueOrThrow({where:{id}})
     if(mode==='MANUAL_TIMEOUT'){
       await until(async()=>!!(await db.$queryRaw`SELECT 1 FROM pgboss.job WHERE name='booking.resolve' AND data->>'eventId'=${event.id} AND state='completed'`).length)
       assert.equal((await read()).status,'PENDING')
       await stock(1)
       await db.booking.update({where:{id},data:{pendingExpiresAt:new Date(0)}})
       await boss.send('booking.expire',{})
     }
     await until(async()=>(await read()).status==='REJECTED')
     assert.equal((await read()).version,2)
     await stock(0)
   }finally{stop();await boss.stop()}
 })
 await t.test('reconcile all fixture nights against allocations',async()=>{
   const mismatch=await db.$queryRaw`SELECT i.date FROM inventory_day i LEFT JOIN booking_night n
     ON n.room_id=i.room_id AND n.date=i.date GROUP BY i.room_id,i.date,i.held,i.confirmed,i.capacity
     HAVING i.held<>count(*) FILTER (WHERE n.allocation='HELD')
       OR i.confirmed<>count(*) FILTER (WHERE n.allocation='CONFIRMED')
       OR i.held+i.confirmed>i.capacity`
   assert.deepEqual(mismatch,[])
 })
 await t.test('DB01b ten orders at once for three rooms: three win, seven are refused, nothing is oversold',async()=>{
   await db.inventoryDay.updateMany({where:{roomId},data:{capacity:3}})
   const quotes=await Promise.all(Array.from({length:10},(_,n)=>offer(n%2)))
   const race=await Promise.all(quotes.map((q,n)=>call('bookings',order(q),randomUUID(),n%2,n%3%2)))
   assert.deepEqual(race.map(r=>r.status).sort(),[...Array(3).fill(201),...Array(7).fill(409)])
   assert(race.filter(r=>r.status===409).every(r=>r.error.code==='AVAILABILITY_CHANGED'))
   await stock(3)
   const won=race.filter(r=>r.status===201).map(r=>r.data.id)
   await Promise.all(won.map((id,n)=>worker(id,'AUTO_REJECT',n%2?db:other)))
   await stock(0)
   await db.inventoryDay.updateMany({where:{roomId},data:{capacity:1}})
 })
})
