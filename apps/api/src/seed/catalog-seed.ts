import type {PrismaClient} from '@prisma/client'
import {createRequire} from 'node:module'

const local=createRequire(import.meta.url)
const seed=local('../../../../packages/test-fixtures/data/Seed_Data.json')
const names:string[]=local('../../../../packages/contracts/spec/openapi.json').components.schemas.Attribute.properties.attribute.enum
const time=(value:string)=>new Date('1970-01-01T'+value+':00Z')
export async function seedCatalog(db:PrismaClient){
  return db.$transaction(async tx=>{
    const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
    const day=(i:number)=>new Date(today.getTime()+i*86400000)
    const label=(i:number)=>day(i).toISOString().slice(0,10)
    const id=seed.idMap,defaults=seed.hotelDefaults
    const {latitude,longitude,timezone}=seed.locationOverrides['DL-DEMO']
    const locationId=id['DL-DEMO']
    await tx.location.create({data:{id:locationId,label:seed.base.context.destination_label,latitude,longitude,timezone}})
    for(const key of Object.keys(seed.policyOverrides)){
      const rule=seed.policyOverrides[key]
      await tx.policy.create({data:{...rule,id:id[key],version:1,summary:seed.base.policies[key].summary,
        cancelBeforeLocalTime:time(rule.cancelBeforeLocalTime)}})
    }
    for(const item of seed.base.catalog){
      const hotelId=id[item.hotel_id],roomId=id[item.room_id]
      await tx.hotel.create({data:{...defaults,id:hotelId,locationId,name:item.hotel_name,
        checkInTime:time(defaults.checkInTime),checkOutTime:time(defaults.checkOutTime)}})
      await tx.roomType.create({data:{id:roomId,hotelId,name:item.name,capacity:item.capacity,policyId:id[item.policy_id],policyVersion:1}})
      for(const attribute of names){
        const confirmed=item.confirmed_amenities.includes(attribute)
        const value=confirmed?true:item.attributes[attribute]??null
        const provenance=value===null?'UNKNOWN':confirmed||attribute.endsWith('_bed')?'CATALOG_VERIFIED':'CURATED_VISUAL'
        await tx.roomAttribute.create({data:{roomId,attribute,value,provenance,version:1,sourceNote:'Seed_Data.json / '+item.room_id}})
      }
      for(const image of seed.approvedAssetBindings.filter((a:{roomId:string})=>a.roomId===roomId)){
        await tx.roomImage.create({data:{id:image.imageId,roomId,version:1,alt:item.name+' · ảnh minh họa',
          objectKey:image.objectKey,sha256:image.sha256,licenseNote:image.sourceNote}})
      }
      for(const [i,rate] of item.nightly_rates.entries()){
        const date=day(4+i)
        await tx.inventoryDay.create({data:{roomId,date,capacity:seed.inventoryDefaultCapacity}})
        await tx.rateDay.create({data:{roomId,date,baseVnd:rate,taxVnd:0,feeVnd:0,version:1}})
      }
    }
    return {version:seed.fixtureVersion,anchor:label(0),checkIn:label(4),checkOut:label(6)}
  })
}
