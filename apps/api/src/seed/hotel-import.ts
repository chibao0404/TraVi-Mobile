import type {Prisma,PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import type {Bed} from '../modules/catalog/beds.js'
import {cityOf} from './hotel-cities.js'

const local=createRequire(import.meta.url)
const seed=local('../../../../packages/test-fixtures/data/Seed_Data.json')
const names:string[]=local('../../../../packages/contracts/spec/openapi.json').components.schemas.Attribute.properties.attribute.enum
type Tx=Prisma.TransactionClient
type Picture={file:string,url:string,sha256:string}
export type SourceRoom={id:string,name:string,priceVND:number,details:string[],pictures:Picture[],areaM2:number|null,beds:string|null,adults:number,view:string|null,ratesVND:Record<string,number|null>}
export type SourceHotel={id:string,name:string,address:string,oldAddress:string,latitude:number,longitude:number,stars:number|null,facilities:Record<string,string[]>,source:string,
  pictures:Picture[],rooms:SourceRoom[],rateSources:Record<string,{label:string}>}
type Center={name:string|null,latitude:number,longitude:number}
export type Distances={cities:Record<string,Center|null>,hotels:Record<string,{roadKm:number|null}>}

/** A stable UUID, so running the import again finds the same rows. */
export function uuid(text:string,first?:string){
  const h=createHash('sha256').update('vietgoing:'+text).digest('hex')
  return (first??h[0])+h.slice(1,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32)
}
const types:[RegExp,Bed['type']][]=[[/king/i,'KING'],[/queen/i,'QUEEN'],[/giường đôi/i,'DOUBLE'],[/giường đơn/i,'SINGLE']]
/** Reads "1 giường đôi hoặc 2 giường đơn, 1 giường lớn (King)". Empty when a part is unclear, never a guess. */
export function readBeds(text:string|null):Bed[]{
  const parts=(text??'').split(', ').map(part=>part.split(' hoặc ').map(one=>{
    const type=types.find(([r])=>r.test(one))?.[1],count=Number(one.match(/^(\d+) giường/)?.[1])
    return type&&count?{type,count}:null
  }))
  if(parts.some(p=>p.includes(null))||parts.filter(p=>p.length>1).length>1)return []
  const choices=Math.max(...parts.map(p=>p.length))
  return Array.from({length:choices},(_,i)=>{
    const sum=new Map<Bed['type'],number>()
    for(const p of parts){const bed=(p[i]??p[0])!;sum.set(bed.type,(sum.get(bed.type)??0)+bed.count)}
    return [...sum].map(([type,count])=>({type,count,...(i?{option:i+1}:{})}))
  }).flat()
}
/** The quoted price of that night. Null is a night the source could not quote, so it is not sold.
 * Other nights take the January quote of the same weekday, or the listed price from Monday to Thursday. */
export function nightly({priceVND,ratesVND}:Pick<SourceRoom,'priceVND'|'ratesVND'>,date:string){
  if(date in ratesVND)return ratesVND[date]
  const sample=({5:'2027-01-08',6:'2027-01-09',0:'2027-01-10'} as Record<number,string>)[new Date(date).getUTCDay()]
  return (sample&&ratesVND[sample])??priceVND
}
/** "Khách sạn ABC Hotel" says it twice, which leaves no space for the name on a card. */
export const shortName=(name:string)=>/hotel/i.test(name)?name.replace(/^Khách sạn\s+/,''):name
const kept=/^(Miễn phí bữa sáng|Miễn phí trẻ em|Giá đã bao gồm VAT)/
/** Facts about the room. Offers of the source's own shop, such as cheap flight tickets, are not ours to promise. */
export const roomText=(r:SourceRoom)=>[r.areaM2&&r.areaM2+' m²',r.view&&(/^view/i.test(r.view)?r.view:'View '+r.view),readBeds(r.beds).length?'':r.beds,...r.details.filter(d=>kept.test(d))].filter(Boolean).join(' · ')
export function hotelText(h:SourceHotel){
  const lines=[h.stars?'Khách sạn '+h.stars+' sao':'',...Object.entries(h.facilities).filter(([,v])=>v.length).map(([k,v])=>k+': '+v.join(', ')),'Địa chỉ trước sáp nhập: '+h.oldAddress]
  return lines.filter(Boolean).join('\n').slice(0,1200)
}
/** Languages and what each room has are left out: they are not facilities of the building. */
export const buildingFacts=(h:SourceHotel)=>({stars:h.stars,facilities:Object.entries(h.facilities).flatMap(([group,names])=>/^(Ngôn Ngữ|Dịch vụ phòng)$/.test(group)?[]:names)})
const time=(value:string)=>new Date('1970-01-01T'+value+':00Z'),stock=seed.inventoryDefaultCapacity
const photo=({file,url,sha256}:Picture)=>({version:1,objectKey:'catalog/hotels/'+file.replace('images/',''),sourceUrl:url,sha256,licenseNote:'Ảnh từ vietgoing.com. Chưa có giấy phép dùng lại ngoài đồ án.'})

/** Removes the hotels that are not in the import. A room some guest booked, quoted, saved or follows is hidden instead. */
async function retire(tx:Tx,keep:string[]){
  await tx.$executeRaw`CREATE TEMP TABLE used_room ON COMMIT DROP AS SELECT id FROM room_type WHERE id IN
    (SELECT room_id FROM booking UNION SELECT room_id FROM quote UNION SELECT room_id FROM stay_candidate UNION SELECT room_id FROM price_watch UNION SELECT room_id FROM media_request WHERE room_id IS NOT NULL)`
  await tx.$executeRaw`CREATE TEMP TABLE old_room ON COMMIT DROP AS SELECT id FROM room_type WHERE hotel_id<>ALL(${keep}::uuid[]) AND id NOT IN (SELECT id FROM used_room)`
  await tx.$executeRaw`UPDATE location SET cover_image_id=NULL WHERE cover_image_id IN (SELECT id FROM room_image WHERE room_id IN (SELECT id FROM old_room))`
  await tx.$executeRaw`DELETE FROM flash_sale_night WHERE sale_id IN (SELECT id FROM flash_sale WHERE room_id IN (SELECT id FROM old_room))`
  for(const table of ['flash_sale','room_pricing','room_bed','room_attribute','room_image','rate_day','inventory_day'])
    await tx.$executeRawUnsafe(`DELETE FROM ${table} WHERE room_id IN (SELECT id FROM old_room)`)
  const rooms=await tx.$executeRaw`DELETE FROM room_type WHERE id IN (SELECT id FROM old_room)`
  const hidden=await tx.$executeRaw`UPDATE room_type SET active=false WHERE active AND hotel_id<>ALL(${keep}::uuid[])`
  await tx.$executeRaw`UPDATE flash_sale SET active=false,withdrawn_at=now() WHERE active AND ends_at>now() AND room_id IN (SELECT id FROM room_type WHERE NOT active)`
  await tx.$executeRaw`DELETE FROM ad_daily WHERE campaign_id IN (SELECT id FROM ad_campaign WHERE hotel_id<>ALL(${keep}::uuid[]))`
  await tx.$executeRaw`DELETE FROM ad_campaign WHERE hotel_id<>ALL(${keep}::uuid[])`
  await tx.$executeRaw`CREATE TEMP TABLE old_hotel ON COMMIT DROP AS SELECT id FROM hotel h WHERE NOT EXISTS(SELECT 1 FROM room_type r WHERE r.hotel_id=h.id) AND id<>ALL(${keep}::uuid[])`
  await tx.$executeRaw`DELETE FROM policy_chunk WHERE hotel_id IN (SELECT id FROM old_hotel)`
  await tx.$executeRaw`DELETE FROM hotel_partner WHERE hotel_id IN (SELECT id FROM old_hotel)`
  const hotels=await tx.$executeRaw`DELETE FROM hotel WHERE id IN (SELECT id FROM old_hotel)`
  return {hotels,rooms,hidden}
}
/** Loads the hotels and replaces every other one. Safe to run again: stock already held or sold stays. */
export async function importHotels(db:PrismaClient,list:SourceHotel[],{cities,hotels:roads}:Distances,through:string){
  const hotels=list.map(h=>({id:uuid('hotel|'+h.id),rooms:h.rooms.map(r=>({id:uuid('room|'+r.id)}))}))
  const result=await db.$transaction(async tx=>{
    const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
    const dates=Array.from({length:(Date.parse(through)- +today)/86400000+1},(_,i)=>new Date(+today+i*86400000).toISOString().slice(0,10))
    const known=new Map((await tx.location.findMany()).map(l=>[l.label,l.id])),skipDuplicates=true
    const removed=await retire(tx,hotels.map(h=>h.id))
    for(const [label,group] of Map.groupBy(list,cityOf)){
      const center=cities[label]??null,middle=(key:'latitude'|'longitude')=>group.reduce((n,h)=>n+h[key],0)/group.length
      const id=known.get(label)??uuid('city|'+label)
      await tx.location.createMany({skipDuplicates,data:[{id,label,timezone:'Asia/Ho_Chi_Minh',latitude:center?.latitude??middle('latitude'),longitude:center?.longitude??middle('longitude'),
        centerName:center&&(center.name??label),centerLatitude:center?.latitude,centerLongitude:center?.longitude}]})
      known.set(label,id)
    }
    for(const h of list){
      const id=uuid('hotel|'+h.id),has=(name:string)=>Object.values(h.facilities).some(v=>v.includes(name))
      const data={locationId:known.get(cityOf(h))!,name:shortName(h.name),address:h.address,description:hotelText(h),latitude:h.latitude,longitude:h.longitude,pointSource:h.source,
        centerRoadKm:roads[h.id]?.roadKm??null,centerRoadSource:roads[h.id]?.roadKm==null?null:'router.project-osrm.org',
        ...buildingFacts(h),checkInTime:time(seed.hotelDefaults.checkInTime),checkOutTime:time(seed.hotelDefaults.checkOutTime)}
      await tx.hotel.upsert({where:{id},update:data,create:{id,...data}})
      for(const [n,r] of h.rooms.entries()){
        const roomId=uuid('room|'+r.id),beds=readBeds(r.beds),wide=beds.some(b=>b.type!=='SINGLE'),single=beds.some(b=>b.type==='SINGLE')
        const row={hotelId:id,name:r.name,description:roomText(r)||null,capacity:r.adults,policyId:seed.idMap['POL-FLEX'],policyVersion:1,active:true}
        await tx.roomType.upsert({where:{id:roomId},update:row,create:{id:roomId,...row}})
        await tx.roomBed.deleteMany({where:{roomId}})
        await tx.roomBed.createMany({data:beds.map(b=>({roomId,...b}))})
        const value:Record<string,boolean|null>={wifi:has('Wifi miễn phí')||null,desk:has('Bàn làm việc')||null,double_bed:beds.length?wide:null,single_bed:beds.length?single:null}
        await tx.roomAttribute.createMany({skipDuplicates,data:names.map(attribute=>({roomId,attribute,value:value[attribute]??null,
          provenance:value[attribute]==null?'UNKNOWN' as const:'CATALOG_VERIFIED' as const,version:1,sourceNote:h.source}))})
        for(const i of n?[]:h.pictures.keys())await tx.roomImage.updateMany({where:{id:uuid('photo|'+h.pictures[i].file,'abcdef'[i])},data:{alt:shortName(h.name)+' · Ảnh '+(i+1)}})
        // Photos are listed by id: the room comes first, the building after it. The building is stored once per hotel.
        await tx.roomImage.createMany({skipDuplicates,data:[...r.pictures.map((p,i)=>({id:uuid('photo|'+p.file,String(i+1)),roomId,alt:r.name+' · Ảnh '+(i+1),...photo(p)})),
          ...(n?[]:h.pictures.map((p,i)=>({id:uuid('photo|'+p.file,'abcdef'[i]),roomId,alt:shortName(h.name)+' · Ảnh '+(i+1),...photo(p)})))]})
        const priced=dates.flatMap(date=>{const vnd=nightly(r,date);return vnd===null?[]:[{date,vnd}]}),on=priced.map(p=>p.date)
        await tx.$executeRaw`INSERT INTO inventory_day(room_id,date,capacity) SELECT ${roomId}::uuid,d,${stock} FROM unnest(${on}::date[]) d ON CONFLICT DO NOTHING`
        await tx.$executeRaw`INSERT INTO rate_day(room_id,date,base_vnd,tax_vnd,fee_vnd,version) SELECT ${roomId}::uuid,d,v,0,0,1 FROM unnest(${on}::date[],${priced.map(p=>p.vnd)}::bigint[]) x(d,v)
          ON CONFLICT(room_id,date) DO UPDATE SET base_vnd=excluded.base_vnd,version=rate_day.version+1 WHERE rate_day.base_vnd<>excluded.base_vnd`
      }
    }
    // Names for the calendar. The prices of these nights are already the quoted ones.
    const days=Object.entries(list[0].rateSources).filter(([,x])=>!/^(Thứ|Chủ nhật)/.test(x.label))
    await tx.holiday.deleteMany()
    await tx.holiday.createMany({data:days.map(([date,x])=>({date:new Date(date),name:x.label,surchargePercent:0}))})
    // The best rated hotel with a photo of its building stands for the city.
    const best=[...list].sort((a,b)=>(b.stars??0)-(a.stars??0)||Number(a.id)-Number(b.id))
    for(const [label,group] of Map.groupBy(best,cityOf))
      await tx.location.update({where:{id:known.get(label)!},data:{coverImageId:uuid('photo|'+group[0].pictures[0].file,'a')}})
    return {removed,cities:new Set(list.map(cityOf)).size,hotels:list.length,rooms:list.flatMap(h=>h.rooms).length,nights:dates.length,through}
  },{timeout:600000,maxWait:10000})
  // A stable shuffle, so one sale window does not hold hotels of a single city.
  return {result,hotels:hotels.sort((a,b)=>a.id.localeCompare(b.id))}
}
