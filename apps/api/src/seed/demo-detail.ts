import type {PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {applyPrices} from '../modules/pricing/pricing.service.js'
import {places} from './demo-places.js'

type Source={id:string,file:string,sourceUrl:string,licenseNote:string}
// Extra room types for every hotel, so search, filters and sold-out states have something to show.
// factor is applied to the hotel's cheapest room. stock is the number of rooms of this type.
const kinds=[
  {key:'single',name:'Phòng đơn tiêu chuẩn',capacity:1,factor:.7,policy:'POL-FLEX',stock:4,attributes:['wifi','single_bed']},
  {key:'saver',name:'Phòng đôi tiết kiệm',capacity:2,factor:.85,policy:'POL-STRICT',stock:3,attributes:['wifi','double_bed']},
  {key:'twin',name:'Phòng hai giường đơn',capacity:2,factor:1,policy:'POL-FLEX',stock:3,attributes:['wifi','single_bed','desk']},
  {key:'deluxe',name:'Phòng Deluxe cửa sổ lớn',capacity:2,factor:1.35,policy:'POL-FLEX',stock:2,attributes:['wifi','double_bed','large_window','desk']},
  {key:'family',name:'Phòng gia đình rộng',capacity:4,factor:1.8,policy:'POL-FLEX',stock:2,attributes:['wifi','double_bed','single_bed']},
  {key:'suite',name:'Suite ban công',capacity:3,factor:2.4,policy:'POL-STRICT',stock:1,attributes:['wifi','double_bed','large_window','desk','wood_material']}
]
/** A stable UUID, so running the seed again finds the same rows. */
function uuid(text:string){
  const h=createHash('sha256').update('travi-detail:'+text).digest('hex')
  return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32)
}
/** Run after seedDemoPlaces on a local demo database. Tests keep their own smaller catalog. */
export async function seedDemoDetail(db:PrismaClient,nights=90){
  const local=(await import('node:module')).createRequire(import.meta.url)
  const seed=local('../../../../packages/test-fixtures/data/Seed_Data.json')
  const names:string[]=local('../../../../packages/contracts/spec/openapi.json').components.schemas.Attribute.properties.attribute.enum
  // Interior photos already in the repo, one entry per file.
  const interiors:Source[]=[...new Map<string,Source>(places.hotels.flatMap((h:{rooms:{images:Source[]}[]})=>h.rooms.flatMap(r=>r.images))
    .filter((i:Source)=>i.file.startsWith('i-')).map((i:Source)=>[i.file,i])).values()]
  return db.$transaction(async tx=>{
    const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
    const dates=Array.from({length:nights},(_,i)=>new Date(today.getTime()+i*86400000)),skipDuplicates=true
    for(const [n,hotel] of places.hotels.entries()){
      const cheapest=Math.min(...hotel.rooms.map((r:{nightlyVnd:number})=>r.nightlyVnd))
      for(const [k,kind] of kinds.entries()){
        const roomId=uuid(hotel.id+':'+kind.key),photo=interiors[(n+k*7)%interiors.length]
        await tx.roomType.createMany({skipDuplicates,data:[{id:roomId,hotelId:hotel.id,name:kind.name,capacity:kind.capacity,
          policyId:seed.idMap[kind.policy],policyVersion:1}]})
        await tx.roomAttribute.createMany({skipDuplicates,data:names.map(attribute=>{
          const value=kind.attributes.includes(attribute)?true:null
          return {roomId,attribute,value,provenance:value?'CATALOG_VERIFIED' as const:'UNKNOWN' as const,version:1,sourceNote:'demo-detail'}
        })})
        await tx.roomImage.createMany({skipDuplicates,data:[{id:uuid(roomId+':photo'),roomId,version:1,alt:kind.name,
          sourceUrl:photo.sourceUrl,licenseNote:photo.licenseNote,objectKey:'catalog/demo/'+photo.file}]})
        // Every third hotel has its suite full for a month and its family room full this week.
        const full=(day:number)=>n%3===0&&(kind.key==='suite'&&day<30||kind.key==='family'&&day<7)
        await tx.inventoryDay.createMany({skipDuplicates,data:dates.map((date,day)=>({roomId,date,capacity:full(day)?0:kind.stock}))})
        await tx.roomPricing.createMany({skipDuplicates,data:[{roomId,baseVnd:Math.round(cheapest*kind.factor/10000)*10000,weekdayPercent:[10,0,-5,0,5,15,25]}]})
      }
    }
    await applyPrices(tx,nights)
    // Text loaded by earlier seeds. Only the old wording is replaced, so later edits are kept.
    for(const {id,name,description} of places.hotels)await tx.hotel.updateMany({where:{id,OR:[{description:{contains:'mô phỏng'}},{description:{contains:'giả lập'}}]},data:{name,description}})
    for(const {id,description} of places.restaurants)await tx.restaurant.updateMany({where:{id,description:{contains:'mô phỏng'}},data:{description}})
    await tx.$executeRaw`UPDATE room_image SET alt=replace(alt,' · ảnh minh họa','') WHERE alt LIKE '% · ảnh minh họa'`
    await tx.$executeRaw`UPDATE restaurant_image SET alt=replace(alt,' · ảnh minh họa','') WHERE alt LIKE '% · ảnh minh họa'`
    // The four test-fixture hotels say they are not real places. Hide their rooms instead of deleting them.
    const hidden=await tx.roomType.updateMany({where:{active:true,hotel:{address:{startsWith:'Địa chỉ minh họa'}}},data:{active:false}})
    return {added:places.hotels.length*kinds.length,hidden:hidden.count}
  },{timeout:120000})
}
