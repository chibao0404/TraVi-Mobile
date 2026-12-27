import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openDatabase} from '../../dist/core/database.js'
import {bedText} from '../../dist/modules/catalog/beds.js'
import {CatalogService} from '../../dist/modules/catalog/catalog.service.js'
import {flashFeed} from '../../dist/modules/flash-sales/flash-sales.service.js'
import {homeFeed} from '../../dist/modules/home/home.service.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {seedFlashSales} from '../../dist/seed/demo-sales.js'
import {cityOf} from '../../dist/seed/hotel-cities.js'
import {importHotels,nightly,readBeds,uuid} from '../../dist/seed/hotel-import.js'

const day=n=>new Date(Date.now()+7*3600000+n*86400000).toISOString().slice(0,10)
const pic=file=>({file,url:'https://image.example/'+file,sha256:'0'.repeat(64)})
const hotel=(id,city,over={})=>({id,name:'Khách sạn Thật '+id,address:'Số 1',oldAddress:'Số 1, Thành phố '+city+', Tỉnh',latitude:12.2+id/1000,longitude:109.19,stars:4,
  facilities:{'Tiện nghi':['Wifi miễn phí'],'Dịch vụ phòng':['Bàn làm việc']},source:'https://example/'+id,pictures:[1,2].map(n=>pic(`images/${id}/hotel/${n}.webp`)),
  rateSources:{[day(4)]:{label:'Ngày lễ'},[day(5)]:{label:'Thứ Bảy'}},
  rooms:[{id:id+'1',name:'Phòng đôi',priceVND:1000000,details:['Miễn phí bữa sáng','Tặng gói ưu đãi đặt vé máy bay siêu rẻ'],pictures:[pic(`images/${id}/room-${id}1/1.webp`)],areaM2:27,
    beds:'1 giường đôi hoặc 2 giường đơn',adults:2,view:'View biển',ratesVND:{[day(4)]:1500000,[day(5)]:null}}],...over})

test('beds and nightly prices are read as the source wrote them',()=>{
  assert.equal(bedText(readBeds('1 giường đôi hoặc 2 giường đơn')),'1 giường Double hoặc 2 giường đơn')
  assert.equal(bedText(readBeds('1 giường đơn, 1 giường lớn (King)')),'1 giường đơn và 1 giường King')
  for(const unclear of [null,'Nhiều giường đơn/đôi','2 giường đôi, Giường tầng'])assert.deepEqual(readBeds(unclear),[])
  const r={priceVND:500000,ratesVND:{'2027-01-08':600000,'2027-01-09':null,'2027-01-10':450000,'2027-02-06':900000}}
  assert.equal(nightly(r,'2027-02-06'),900000)
  assert.equal(nightly(r,'2027-01-09'),null)
  assert.equal(nightly(r,'2027-01-15'),600000)
  assert.equal(nightly(r,'2027-01-17'),450000)
  assert.equal(nightly(r,'2027-01-12'),500000)
  assert.equal(cityOf({name:'x',oldAddress:'1 A, Quận 1, Hồ Chí Minh'}),'TP. Hồ Chí Minh')
  assert.equal(cityOf({name:'x',oldAddress:'1 A, Huyện Sapa, Lào Cai'}),'Sa Pa')
})
test('real hotels replace the old ones and keep what guests own',async t=>{
  const db=openDatabase(process.env.DATABASE_URL)
  t.after(()=>db.$disconnect())
  await seedCatalog(db);await seedDemoPlaces(db,10)
  const user=await db.appUser.create({data:{id:randomUUID(),firebaseUid:'import-guest',kind:'REGISTERED'}})
  const followed=await db.roomType.findFirst({where:{active:true},include:{hotel:true}})
  await db.priceWatch.create({data:{id:randomUUID(),ownerId:user.id,roomId:followed.id,checkIn:new Date(day(2)),checkOut:new Date(day(3)),startVnd:1n,lastVnd:1n,lastLeft:1}})
  const list=Array.from({length:9},(_,i)=>hotel(i+1,'Nha Trang')),distances={cities:{'Nha Trang':{name:'Tháp',latitude:12.24,longitude:109.19}},hotels:{1:{roadKm:7.7}}}
  const first=await importHotels(db,list,distances,day(70))
  assert.equal(await db.roomType.count({where:{active:true}}),9)
  assert.equal((await db.roomType.findUnique({where:{id:followed.id}})).active,false)
  assert.equal(await db.priceWatch.count(),1)
  assert.equal(await db.hotel.count(),10)

  const id=uuid('hotel|1'),roomId=uuid('room|11'),catalog=new CatalogService(db),shown=await catalog.hotel(id)
  assert.equal(shown.distanceToCenterKm,7.7)
  assert(!('centerRoadKm' in shown)&&!('centerRoadSource' in shown))
  assert.match(shown.description,/4 sao[\s\S]*Wifi miễn phí/)
  const room=await catalog.room(roomId)
  assert.deepEqual(room.beds,[{type:'DOUBLE',count:1},{type:'SINGLE',count:2,option:2}])
  assert.equal(room.description,'27 m² · View biển · Miễn phí bữa sáng')
  assert.deepEqual(room.images.map(i=>i.alt),['Phòng đôi · Ảnh 1','Khách sạn Thật 1 · Ảnh 1','Khách sạn Thật 1 · Ảnh 2'])
  const rate=async n=>(await db.rateDay.findFirst({where:{roomId,date:new Date(day(n))}}))?.baseVnd??null
  assert.equal(await rate(4),1500000n);assert.equal(await rate(5),null);assert.equal(await rate(1),1000000n)
  assert.deepEqual((await db.holiday.findMany()).map(h=>h.name),['Ngày lễ'])

  await db.inventoryDay.updateMany({where:{roomId,date:new Date(day(1))},data:{held:1}})
  list[0].rooms[0].priceVND=1200000
  await importHotels(db,list,distances,day(70))
  assert.equal(await rate(1),1200000n)
  assert.equal((await db.inventoryDay.findFirst({where:{roomId,date:new Date(day(1))}})).held,1)
  assert.equal(await db.hotel.count(),10)

  await seedFlashSales(db,2,first.hotels,8)
  const {slots}=await db.$transaction(tx=>flashFeed(tx,user.id))
  assert.equal(slots.length,4)
  for(const s of slots){assert.equal(s.items.length,8);assert.equal(new Set(s.items.map(i=>i.hotelName)).size,8)}
  const {feed:home}=await db.$transaction(tx=>homeFeed(tx,user.id))
  assert(home.recommended.length&&home.recommended.every(x=>x.cover.alt.endsWith('Ảnh 1')))
})
