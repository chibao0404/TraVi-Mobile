import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {mixes,seat} from '../../dist/modules/catalog/combos.js'
import {transaction} from '../../dist/core/transaction.js'
import {transition} from '../../dist/modules/bookings/booking-lifecycle.js'

const DAY=86400000,day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*DAY)
function errors(rule,x,at='$'){
  if(rule.$ref)return errors(schemas[rule.$ref.split('/').pop()],x,at)
  if(rule.anyOf)return rule.anyOf.some(r=>!errors(r,x,at).length)?[]:[at+' anyOf']
  if(rule.type==='array')return !Array.isArray(x)||x.length>(rule.maxItems??Infinity)||x.length<(rule.minItems??0)?[at+' array']:x.flatMap((v,i)=>errors(rule.items,v,at+'['+i+']'))
  if(rule.type==='object')return x===null||typeof x!=='object'?[at]:[...rule.required.filter(k=>!Object.hasOwn(x,k)).map(k=>at+'.'+k+' missing'),
    ...Object.keys(x).flatMap(k=>rule.properties[k]?errors(rule.properties[k],x[k],at+'.'+k):[at+'.'+k+' extra'])]
  return []
}
test('groups are split into useful rooms only and everyone gets a place',()=>{
  const plain=x=>x.map(m=>m.join('+')).sort()
  assert.deepEqual(plain(mixes(6,[{capacity:2,stock:3},{capacity:3,stock:3}])),['0+2','2+1','3+0'])
  assert.deepEqual(plain(mixes(6,[{capacity:2,stock:2}])),[],'not enough rooms')
  assert.deepEqual(plain(mixes(4,[{capacity:4,stock:3}])),[],'one room is not a combo')
  assert.deepEqual(plain(mixes(4,[{capacity:4,stock:3},{capacity:2,stock:1}],2)),['1+1','2+0'],'the guest may ask for more rooms than needed')
  assert.deepEqual([mixes(2,[{capacity:2,stock:9}],3),mixes(9,[{capacity:2,stock:9}],3)],[[],[]],'an empty room or a missing bed is no answer')
  assert.deepEqual(plain(mixes(6,[{capacity:4,stock:1},{capacity:2,stock:3}])),['0+3','1+1'])
  assert.deepEqual([seat(6,[{capacity:3,quantity:2}]),seat(5,[{capacity:3,quantity:1},{capacity:2,quantity:1}]),seat(7,[{capacity:3,quantity:2}])],[[6],[3,2],null])
  for(let guests=3;guests<=20;guests++)for(const mix of mixes(guests,[{capacity:2,stock:5},{capacity:3,stock:4},{capacity:5,stock:3}])){
    const rooms=mix.map((quantity,i)=>({quantity,capacity:[2,3,5][i]})).filter(r=>r.quantity),each=seat(guests,rooms)
    assert.ok(mix.reduce((a,b)=>a+b)>1&&mix.reduce((a,b)=>a+b)<=8)
    assert.equal(each.reduce((a,b)=>a+b),guests);rooms.forEach((r,i)=>assert.ok(each[i]>=r.quantity&&each[i]<=r.quantity*r.capacity))
  }
})
test('a group finds, prices, books and cancels several rooms as one order',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()+'/api/v1/'
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(who,path,method='GET',body,key=randomUUID())=>{
    const r=await fetch(root+path,{method,headers:{'content-type':'application/json','Idempotency-Key':key,authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const city=await db.location.findFirstOrThrow({where:{label:'TP. Hồ Chí Minh'}})
  const criteria={sort:'RELEVANCE',locationId:city.id,checkIn:day(4),checkOut:day(6),guests:6,budgetTotalVnd:null,mandatory:[],preferences:[]}
  const scope={stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null},dates={gte:new Date(criteria.checkIn),lt:new Date(criteria.checkOut)}
  let n=0
  async function guest(change={}){
    const key='c'+n++,row=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}})
    users[key]={...row,expiresAt:Date.now()+3600000}
    const made=await call(key,'contexts','POST',{scope,criteria:{...criteria,...change}})
    assert.equal(made.status,201,JSON.stringify(made))
    const g={key,ctx:made.data}
    g.find=async()=>(await call(key,'contexts/'+g.ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data
    g.offer=(rooms,k)=>call(key,'quotes','POST',{contextId:g.ctx.id,contextRevision:1,roomId:rooms[0].roomId,stayId:null,expectedStayRevision:null,rooms},k)
    g.book=(q,k)=>call(key,'bookings','POST',{quoteId:q.id,contextRevision:1,acceptedPolicyVersion:q.policy.version},k)
    return g
  }
  const pick=x=>x.rooms.map(r=>({roomId:r.room.id,quantity:r.quantity}))
  const stock=async rooms=>(await db.inventoryDay.findMany({where:{roomId:{in:rooms.map(r=>r.roomId)},date:dates},orderBy:[{roomId:'asc'},{date:'asc'}]})).map(d=>[d.held,d.confirmed])
  const me=await guest(),found=await me.find()
  await t.test('no single room fits, so combos do, with real prices and enough beds',async()=>{
    assert.equal(found.items.length,0);assert.ok(found.combos.length>1&&found.combos.length<=6)
    assert.deepEqual(errors({$ref:'#/SearchResult'},found),[])
    for(const x of found.combos){
      assert.equal(new Set(x.rooms.map(r=>r.room.hotelId)).size,1);assert.equal(new Set(x.rooms.map(r=>r.room.policy.id)).size,1)
      assert.equal(x.rooms.reduce((s,r)=>s+r.guests,0),6);assert.equal(x.totalVnd,x.rooms.reduce((s,r)=>s+r.totalVnd,0))
      for(const r of x.rooms){
        const rate=await db.rateDay.findMany({where:{roomId:r.room.id,date:dates}})
        assert.equal(r.totalVnd,r.quantity*rate.reduce((s,d)=>s+Number(d.baseVnd+d.taxVnd+d.feeVnd),0));assert.ok(r.guests<=r.quantity*r.room.capacity)
      }
    }
    const totals=found.combos.map(x=>x.totalVnd);assert.deepEqual(totals,[...totals].sort((a,b)=>a-b))
    // Budget, distance and small parties follow the same search.
    const tight=await (await guest({budgetTotalVnd:totals[0]})).find();assert.ok(tight.combos.every(x=>x.totalVnd<=totals[0]))
    const near=(await (await guest({sort:'DISTANCE_ASC'})).find()).combos.map(x=>x.distanceToCenterKm??9999);assert.deepEqual(near,[...near].sort((a,b)=>a-b))
    assert.equal((await (await guest({guests:2})).find()).combos,undefined)
    const four=await (await guest({guests:4})).find();assert.ok(four.items.length&&four.combos.length)
    const wifi=await (await guest({mandatory:['desk']})).find()
    for(const x of wifi.combos??[])for(const r of x.rooms)assert.ok(r.room.attributes.some(a=>a.attribute==='desk'&&a.value))
  })
  const combo=found.combos[0],rooms=pick(combo)
  await t.test('one quote and one order hold, confirm and release every room',async()=>{
    const key=randomUUID(),q=await me.offer(rooms,key)
    assert.equal(q.status,201,JSON.stringify(q));assert.deepEqual(errors({$ref:'#/Quote'},q.data),[])
    assert.equal(q.data.price.totalVnd,combo.totalVnd);assert.equal(q.data.price.nights.reduce((s,x)=>s+x.totalVnd,0),combo.totalVnd)
    assert.equal((await me.offer(rooms,key)).data.id,q.data.id)
    assert.equal((await me.offer(rooms.map(r=>({...r,quantity:r.quantity+1})),key)).error.code,'IDEMPOTENCY_CONFLICT')
    const b=await me.book(q.data);assert.ok([200,201,202].includes(b.status),JSON.stringify(b));assert.deepEqual(errors({$ref:'#/Booking'},b.data),[])
    assert.deepEqual(b.data.rooms.map(r=>[r.roomId,r.quantity]),rooms.map(r=>[r.roomId,r.quantity]))
    const want=(i)=>[...rooms].sort((a,b)=>a.roomId<b.roomId?-1:1).flatMap(r=>[0,1].map(()=>i?[0,r.quantity]:[r.quantity,0]))
    assert.deepEqual(await stock(rooms),want(0))
    await transaction(db,tx=>transition(tx,b.data.id,1,'AUTO_CONFIRM'));assert.deepEqual(await stock(rooms),want(1))
    const now=await call(me.key,'bookings/'+b.data.id);assert.equal(now.data.status,'CONFIRMED')
    if(now.data.cancelAllowed){
      const c=await call(me.key,'bookings/'+b.data.id+'/cancel','POST',{expectedVersion:2,reason:null});assert.equal(c.data.status,'CANCELLED')
      assert.ok((await stock(rooms)).every(([h,c])=>h===0&&c===0))
    }
  })
  await t.test('a rejected order gives every room back',async()=>{
    const g=await guest(),b=await g.book((await g.offer(rooms)).data),before=await stock(rooms)
    await transaction(db,tx=>transition(tx,b.data.id,1,'AUTO_REJECT'));const after=await stock(rooms)
    assert.ok(before.some(([h])=>h>0)&&after.every(([h])=>h===0))
  })
  await t.test('two groups race for the last rooms: one gets all of them, the other gets none',async()=>{
    // Mixed or not, one group needs more than half of the three rooms of its first type.
    const x=found.combos.find(c=>c.rooms.some(r=>r.quantity>=2))??combo,want=pick(x),a=await guest(),b=await guest(),free=await stock(want)
    const quotes=await Promise.all([a,b].map(async g=>(await g.offer(want)).data)),done=await Promise.all([a.book(quotes[0]),b.book(quotes[1])])
    assert.deepEqual(done.map(r=>r.error?.code??'OK').sort(),['AVAILABILITY_CHANGED','OK'])
    const held=await stock(want);assert.equal(held.reduce((s,[h])=>s+h,0)-free.reduce((s,[h])=>s+h,0),2*x.roomCount)
    // The next search no longer offers what is gone.
    assert.ok(!(await (await guest()).find()).combos.some(c=>JSON.stringify(pick(c))===JSON.stringify(want)))
    const winner=done.find(r=>r.data);await transaction(db,tx=>transition(tx,winner.data.id,1,'AUTO_REJECT'))
  })
  await t.test('changed prices, mixed hotels and odd requests are refused',async()=>{
    const g=await guest(),q=(await g.offer(rooms)).data
    await db.rateDay.updateMany({where:{roomId:rooms.at(-1).roomId,date:dates},data:{version:{increment:1}}})
    assert.equal((await g.book(q)).error.code,'QUOTE_CHANGED');assert.ok((await stock(rooms)).every(([h])=>h===0))
    const other=found.combos.find(x=>x.hotelName!==combo.hotelName).rooms[0].room.id,h=await guest()
    for(const [bad,status] of [[[{roomId:rooms[0].roomId,quantity:1},{roomId:other,quantity:2}],409],[[{roomId:rooms[0].roomId,quantity:1}],409],[[],400],[[{roomId:rooms[0].roomId,quantity:9}],400],
      [[{roomId:rooms[0].roomId,quantity:1},{roomId:rooms[0].roomId,quantity:1}],400],[[{roomId:rooms[0].roomId,quantity:2,price:1}],400]])
      assert.equal((await (bad.length?h.offer(bad):call(h.key,'quotes','POST',{contextId:h.ctx.id,contextRevision:1,roomId:other,stayId:null,expectedStayRevision:null,rooms:[]}))).status,status,JSON.stringify(bad))
    // Without rooms, a single room still has to be large enough.
    assert.equal((await call(h.key,'quotes','POST',{contextId:h.ctx.id,contextRevision:1,roomId:rooms[0].roomId,stayId:null,expectedStayRevision:null})).error.code,'AVAILABILITY_CHANGED')
  })
  await t.test('a Flash Sale reduces its rooms, takes one place for each and gives them back',async()=>{
    const roomId=rooms[0].roomId,want=[{roomId,quantity:2}],change={guests:2,rooms:2}
    const [room,owner]=[await db.roomType.findUniqueOrThrow({where:{id:roomId}}),await db.appUser.findFirstOrThrow()],free=await stock(want)
    await db.flashSale.updateMany({data:{active:false}})
    const sale=await db.flashSale.create({data:{id:randomUUID(),roomId,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000),percentOff:25,quota:3,submittedBy:owner.id,
      stayFrom:dates.gte,stayTo:dates.lt,night:{create:[{date:dates.gte}]}}})
    const rate=await db.rateDay.findMany({where:{roomId,date:dates},orderBy:{date:'asc'}}),gross=rate.map(d=>2*Number(d.baseVnd+d.taxVnd+d.feeVnd))
    const cut=[rate[0].baseVnd,rate[0].taxVnd,rate[0].feeVnd].reduce((n,v)=>n+Number(v*75n/100n),0)*2,total=cut+gross[1]
    const a=await guest(change),list=await a.find();assert.equal(list.items.length,0);assert.ok(list.combos.every(x=>x.roomCount===2));assert.deepEqual(errors({$ref:'#/SearchResult'},list),[])
    const q=(await a.offer(want)).data;assert.deepEqual(errors({$ref:'#/Quote'},q),[])
    assert.deepEqual([q.price.totalVnd,q.price.flashSale.originalTotalVnd,q.price.flashSale.nights,q.rooms[0].percentOff,room.name],[total,gross[0]+gross[1],[{date:criteria.checkIn,originalTotalVnd:gross[0]}],25,q.rooms[0].name])
    const b=await a.book(q);assert.ok(b.data,JSON.stringify(b));assert.deepEqual(errors({$ref:'#/Booking'},b.data),[])
    const claimed=async()=>(await db.flashSale.findUniqueOrThrow({where:{id:sale.id}})).claimed;assert.equal(await claimed(),2)
    // One place is left, which is not enough for two rooms, so the next group pays the normal price.
    const next=(await (await guest(change)).offer(want));if(next.data)assert.deepEqual([next.data.price.totalVnd,next.data.price.flashSale],[gross[0]+gross[1],undefined]);else assert.equal(next.error.code,'AVAILABILITY_CHANGED')
    await transaction(db,tx=>transition(tx,b.data.id,1,'AUTO_REJECT'));assert.equal(await claimed(),0);assert.deepEqual(await stock(want),free)
    // A search for two rooms is not answered by three.
    assert.equal((await (await guest({guests:3,rooms:2})).offer([{roomId,quantity:3}])).error.code,'AVAILABILITY_CHANGED')
  })
  await t.test('stock always equals the orders that hold it',async()=>{
    const wrong=await db.$queryRaw`SELECT i.date FROM inventory_day i LEFT JOIN booking_night n ON n.room_id=i.room_id AND n.date=i.date GROUP BY i.room_id,i.date,i.held,i.confirmed,i.capacity
      HAVING i.held<>coalesce(sum(n.quantity) FILTER (WHERE n.allocation='HELD'),0) OR i.confirmed<>coalesce(sum(n.quantity) FILTER (WHERE n.allocation='CONFIRMED'),0) OR i.held+i.confirmed>i.capacity`
    assert.deepEqual(wrong,[])
  })
})
