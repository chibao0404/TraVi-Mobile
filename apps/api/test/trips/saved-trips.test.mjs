import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {matches,schemas} from '../../dist/core/contract.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {arrange} from '../../dist/modules/trips/arrange.js'
import {schedule} from '../../dist/modules/trips/scheduler.js'
import {TripsService} from '../../dist/modules/trips/trips.service.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'

const DAY=86400000
const near=(n,extra={})=>({id:String(n),name:'P'+n,address:'',description:null,tags:['NATURE'],latitude:11.94+n/1000,longitude:108.44,openRanges:[['08:00','18:00']],
  priceMinVnd:0,priceMaxVnd:0,checkedOn:null,sources:[],images:[],...extra})
const hotel={latitude:11.94,longitude:108.44,checkIn:840,checkOut:720}
const stop=(place,kind='ATTRACTION')=>({kind,place,minutes:60,outdoor:true})
const times=days=>days.map(d=>d.items.map(i=>[i.kind,i.start,i.end,i.place?.id??null]))

test('an unchanged order keeps the times of the first plan',()=>{
  const sights=Array.from({length:12},(_,i)=>({...near(i+1),outdoor:true,visitMinutes:60,priority:3})),food=[near(90,{openRanges:[['06:00','22:00']]})]
  for(const pace of ['RELAXED','NORMAL','PACKED']){
    const days=schedule({checkIn:'2027-01-12',checkOut:'2027-01-14',interests:[],pace},sights,food,hotel,new Map())
    const order=days.map(d=>d.items.filter(i=>i.place).map(i=>stop(i.place,i.kind)))
    assert.deepEqual(times(arrange(days.map(d=>d.date),order,hotel,pace,[],new Map(),new Map())),times(days),pace)
  }
})
test('a new order is timed again, flags a shut place and refuses an endless day',()=>{
  const plan=(order,rain=new Map())=>arrange(['2027-01-12','2027-01-13'],order,hotel,'NORMAL',['NATURE'],rain,new Map())
  const early=near(1,{openRanges:[['07:00','09:00']]})
  const [first,last]=plan([[stop(early)],[stop(near(2)),stop(near(3)),stop(near(4)),stop(near(5))]],new Map([['2027-01-12',90]]))
  assert.deepEqual(first.items.map(i=>i.kind),['CHECK_IN','ATTRACTION'])
  assert(first.items[1].notes.includes('CLOSED_THEN')&&first.items[1].notes.includes('RAIN'));assert(first.items[1].reasons.includes('INTEREST'))
  const out=last.items.findIndex(i=>i.kind==='CHECK_OUT')
  assert(out>0&&out<last.items.length-1,'check-out stays at the hotel hour between the visits');assert.equal(last.items[out].start,'11:30')
  assert(last.items[out-1].end<='11:30')
  assert.deepEqual(plan([[],[]]).map(d=>d.items.map(i=>i.kind)),[['CHECK_IN'],['CHECK_OUT']])
  assert.equal(plan([Array.from({length:12},(_,i)=>stop(near(i+1))),[]]),undefined)
})
test('saved trips are private, editable by order only and open in a calendar',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(who,path='',method='GET',body)=>{
    const r=await fetch(root+'/api/v1/trips'+path,{method,headers:{'content-type':'application/json',authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  for(const [who,kind] of [['a','REGISTERED'],['b','REGISTERED'],['guest','GUEST']])
    users[who]={...await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}}),expiresAt:Date.now()+3600000}
  const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*DAY)
  const dalat=await db.location.findFirstOrThrow({where:{label:'Đà Lạt'}})
  const plan=await app.get(TripsService).preview(users.a.id,{locationId:dalat.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd:null,interests:['NATURE'],pace:'NORMAL',roomId:null,excludeIds:[]})
  const answer=async(ownerId,response,state='COMPLETED')=>{
    const context=await db.searchContext.create({data:{id:randomUUID(),ownerId,criteria:{},scope:{},expiresAt:new Date(Date.now()+DAY)}})
    return (await db.conversationTurn.create({data:{id:randomUUID(),ownerId,contextId:context.id,contextRevision:1,requestHash:randomUUID(),state,stage:'DONE',validatedResponse:response,expiresAt:new Date(Date.now()+DAY)}})).id
  }
  const turnId=await answer(users.a.id,{trip:{plan,note:null,preferIds:[],excludeIds:[]}}),plain=await answer(users.a.id,{summary:'x'})
  const saved=await call('a','','POST',{turnId})
  assert.equal(saved.status,200,JSON.stringify(saved))
  const id=saved.data.id,order=p=>p.days.map(d=>d.items.flatMap(i=>i.place?.id??[]))
  await t.test('only an own answer with a trip is saved, once',async()=>{
    assert(matches(schemas.SavedTrip.properties.title,saved.data.title));assert.equal(saved.data.title,'Đà Lạt 3 ngày 2 đêm')
    assert.deepEqual(saved.data.plan,JSON.parse(JSON.stringify(plan)))
    const again=await Promise.all([1,2,3].map(()=>call('a','','POST',{turnId})))
    assert(again.every(r=>r.data.id===id));assert.equal(await db.savedTrip.count({where:{ownerId:users.a.id}}),1)
    assert.equal((await call('b','','POST',{turnId})).status,404);assert.equal((await call('a','','POST',{turnId:plain})).status,404)
    assert.equal((await call('guest','','POST',{turnId})).status,403);assert.equal((await call('a','','POST',{turnId,plan})).status,400)
    // It stays after the conversation is gone.
    await db.conversationTurn.delete({where:{id:turnId}});assert.equal((await call('a','/'+id)).status,200)
  })
  await t.test('nobody else can list, read, edit, export or delete it',async()=>{
    const list=await call('a')
    assert(matches(schemas.SavedTripPage,list.data),JSON.stringify(list.data));assert.equal(list.data.items[0].places,order(plan).flat().length)
    assert.deepEqual((await call('b')).data.items,[])
    const edit={expectedVersion:1,title:'x',days:order(plan)}
    for(const [path,method,body] of [['','GET'],['','PUT',edit],['','DELETE'],['/places','GET'],['/calendar','POST']])assert.equal((await call('b','/'+id+path,method,body)).status,404,method+path)
    assert.equal((await call('nobody','/'+id)).status,401)
  })
  await t.test('a new order gets new times and costs from the server',async()=>{
    const {items}=(await call('a','/'+id+'/places')).data,extra=items.find(x=>x.kind==='ATTRACTION'),used=order(plan)
    assert(items.some(x=>x.kind==='MEAL')&&items.every(x=>x.place.id&&x.place.name));assert(!items.some(x=>x.kind==='ATTRACTION'&&used.flat().includes(x.place.id)))
    const days=used.map(d=>[...d]);days[1]=[extra.place.id,...days[1].reverse().slice(0,2)]
    const next=await call('a','/'+id,'PUT',{expectedVersion:1,title:'Đi cùng bạn',days})
    assert.equal(next.status,200,JSON.stringify(next));assert.equal(next.data.version,2);assert.equal(next.data.title,'Đi cùng bạn')
    assert.deepEqual(order(next.data.plan),days)
    for(const d of next.data.plan.days)for(let i=1;i<d.items.length;i++)assert(d.items[i].start>=d.items[i-1].end)
    const cost=next.data.plan.days.flatMap(d=>d.items).reduce((n,i)=>n+(i.place?.priceMinVnd??0)*2,0)
    assert.equal(next.data.plan.costs.extraMinVnd,cost);assert.equal(next.data.plan.costs.lodgingVnd,plan.costs.lodgingVnd)
    assert.equal((await call('a','/'+id,'PUT',{expectedVersion:1,title:'x',days})).error.code,'VERSION_STALE')
    for(const [bad,title='x'] of [[days.slice(1)],[[[randomUUID()],[],[]]],[[[extra.place.id],[extra.place.id],[]]],[days,' ']])
      assert.equal((await call('a','/'+id,'PUT',{expectedVersion:2,title,days:bad})).status,400)
    assert.equal((await call('a','/'+id)).data.version,2)
  })
  await t.test('the calendar link works without a sign-in until it is replaced or expires',async()=>{
    const {path}=(await call('a','/'+id+'/calendar','POST')).data,file=await fetch(root+path),text=await file.text(),flat=text.replaceAll('\r\n ','')
    assert.equal(file.status,200);assert.match(file.headers.get('content-type'),/^text\/calendar/)
    const now=(await call('a','/'+id)).data.plan,steps=now.days.flatMap(d=>d.items.map(i=>({date:d.date,...i})))
    assert.equal(flat.match(/BEGIN:VEVENT/g).length,steps.length)
    const at=new Date(steps[0].date+'T'+steps[0].start+':00+07:00').toISOString().replace(/[-:]|\.000/g,'')
    assert(flat.includes('DTSTART:'+at));assert(flat.includes('SUMMARY:Nhận phòng: '))
    assert.equal(new Set(flat.match(/UID:.+/g)).size,steps.length);assert(text.split('\r\n').every(l=>Buffer.byteLength(l)<=75))
    const second=(await call('a','/'+id+'/calendar','POST')).data.path
    assert.equal((await fetch(root+path)).status,404);assert.equal((await fetch(root+second)).status,200)
    assert(!JSON.stringify(await db.savedTrip.findUnique({where:{id}})).includes(second.split('/').at(-1)))
    await db.savedTrip.update({where:{id},data:{calendarExpiresAt:new Date(Date.now()-1000)}});assert.equal((await fetch(root+second)).status,404)
    assert.equal((await fetch(root+'/api/v1/trips/calendar/x')).status,404)
  })
  await t.test('delete removes it',async()=>{
    assert.equal((await call('a','/'+id,'DELETE')).data.ok,true);assert.equal((await call('a','/'+id)).status,404)
  })
})
