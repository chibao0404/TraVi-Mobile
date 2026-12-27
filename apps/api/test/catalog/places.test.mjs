import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {matches,schemas} from '../../dist/core/contract.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {distance} from '../../dist/modules/catalog/geo.js'
import {inCity} from '../../dist/modules/catalog/criteria.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {bedText,sleeps} from '../../dist/modules/catalog/beds.js'
import {seedDemoDetail} from '../../dist/seed/demo-detail.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'

const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*86400000)
test('places are found by typed words, and a search around one is sorted by distance',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()+'/api/v1/'
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(path,method='GET',body,who='')=>{
    const r=await fetch(root+path,{method,headers:{'content-type':'application/json','Idempotency-Key':randomUUID(),authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const find=async text=>(await call('places?q='+encodeURIComponent(text))).data.items
  const city=await db.location.findFirstOrThrow({where:{label:'TP. Hồ Chí Minh'}})
  await t.test('names match with or without accents, cities first',async()=>{
    const plain=await find('ho chi minh'),typed=await find('Hồ Chí Minh')
    assert.deepEqual(plain,typed)
    assert.equal(plain[0].kind,'CITY');assert.equal(plain[0].locationId,city.id)
    assert(plain.length<=10&&plain.every(x=>matches(schemas.Place,x)))
    assert.deepEqual(await find('khongcogiodau'),[])
  })
  await t.test('only hotels with a known position are offered',async()=>{
    const hotel=await db.hotel.findFirstOrThrow({where:{latitude:{not:null},roomType:{some:{active:true}}}})
    assert((await find(hotel.name)).some(x=>x.id===hotel.id&&x.kind==='HOTEL'&&x.latitude===hotel.latitude))
    await db.hotel.update({where:{id:hotel.id},data:{latitude:null,longitude:null}})
    assert(!(await find(hotel.name)).some(x=>x.id===hotel.id))
    await db.hotel.update({where:{id:hotel.id},data:{latitude:hotel.latitude,longitude:hotel.longitude}})
  })
  await t.test('a long word with a slip still finds the hotel, a wrong place does not',async()=>{
    const hotel=await db.hotel.findFirstOrThrow({where:{latitude:{not:null},roomType:{some:{active:true}}}}),name=hotel.name
    await db.hotel.update({where:{id:hotel.id},data:{name:'InterContinental Bán Đảo'}})
    assert.equal((await find('Intercontinential'))[0].id,hotel.id);assert.equal((await find('intercontinetal ban dao'))[0].id,hotel.id)
    assert.deepEqual(await find('Intercontinential Grand Ho Tram'),[]);assert.deepEqual(await find('internacional'),[])
    await db.hotel.update({where:{id:hotel.id},data:{name}})
  })
  await t.test('bad queries are refused',async()=>{
    for(const q of ['places','places?q=','places?q='+'a'.repeat(81),'places?q=a&x=1'])assert.equal((await call(q)).status,400,q)
  })
  await t.test('results around a point come nearest first and keep the point in the saved context',async()=>{
    const row=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind:'REGISTERED'}})
    users.g={...row,expiresAt:Date.now()+3600000}
    const target=await db.hotel.findFirstOrThrow({where:{locationId:city.id,latitude:{not:null},roomType:{some:{active:true}}},orderBy:{id:'desc'}})
    const near={latitude:target.latitude,longitude:target.longitude,label:target.name}
    const criteria={sort:'RELEVANCE',locationId:city.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd:null,mandatory:[],preferences:[],near}
    const scope={stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null}
    const made=await call('contexts','POST',{scope,criteria},'g')
    assert.equal(made.status,201,JSON.stringify(made));assert.deepEqual(made.data.criteria.near,near)
    const page=await call('contexts/'+made.data.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null},'g')
    assert.equal(page.status,200,JSON.stringify(page))
    const {items}=page.data,km=items.map(x=>x.near.distanceKm??Infinity)
    assert(items.length>1);assert(items.every(x=>matches(schemas.RoomCard.properties.near,x.near)))
    assert.deepEqual(km,[...km].sort((a,b)=>a-b));assert.equal(km[0],0);assert.equal(items[0].hotelName,target.name)
    const hotels=new Map((await db.hotel.findMany()).map(h=>[h.id,h]))
    for(const x of items)assert.equal(x.near.distanceKm,distance(near,hotels.get(x.room.hotelId)))
    for(const bad of [{...near,latitude:91},{...near,label:''},{...near,extra:1},{latitude:1,longitude:1}])
      assert.equal((await call('contexts','POST',{scope,criteria:{...criteria,near:bad}},'g')).status,400)
    for(const rooms of ['two',0,9])assert.equal((await call('contexts','POST',{scope,criteria:{...criteria,rooms}},'g')).status,400)
  })
  await t.test('another city drops the point, the same city keeps it',()=>{
    const c={locationId:'a',near:{latitude:1,longitude:2,label:'x'},guests:2}
    assert.equal(inCity(c,'a'),c);assert.deepEqual(inCity(c,'b'),{locationId:'b',guests:2})
  })
  await t.test('every room says which beds it has, and the beds fit the guest limit and the photo',async()=>{
    await db.roomBed.deleteMany()
    await seedDemoPlaces(db,2);await seedDemoDetail(db,2)
    const rooms=await db.roomType.findMany({where:{active:true},include:{roomBed:true,roomAttribute:true,roomImage:{where:{active:true}}}})
    assert(rooms.length>200)
    for(const r of rooms){
      assert.equal(r.roomBed.reduce((n,b)=>n+b.count*sleeps[b.type],0),r.capacity,r.name);assert(r.capacity>1,r.name)
      const has=k=>r.roomAttribute.find(a=>a.attribute===k).value===true,wide=r.roomBed.some(b=>['KING','QUEEN','DOUBLE'].includes(b.type))
      assert.equal(has('double_bed'),wide,r.name);assert.equal(has('single_bed'),r.roomBed.some(b=>b.type==='SINGLE'),r.name)
    }
    const picked=rooms.find(r=>r.name==='Suite ban công'),shown=(await call('rooms/'+picked.id)).data
    assert(matches(schemas.Room,shown));assert.equal(bedText(shown.beds),'1 giường King và 1 sofa giường')
    await db.roomBed.update({where:{roomId_option_type:{roomId:picked.id,option:1,type:'SOFA'}},data:{count:2}})
    await seedDemoDetail(db,2)
    assert.equal((await db.roomBed.findFirst({where:{roomId:picked.id,type:'SOFA'}})).count,2)
  })
})
