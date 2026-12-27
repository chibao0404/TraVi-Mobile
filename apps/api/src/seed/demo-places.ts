import type {PrismaClient} from '@prisma/client'
import {createRequire} from 'node:module'
import {applyPrices} from '../modules/pricing/pricing.service.js'
import {giveBeds,photoBeds} from './demo-beds.js'

const local=createRequire(import.meta.url)
export const places=local('../../../../packages/test-fixtures/data/Demo_Places.json')
const sights=local('../../../../packages/test-fixtures/data/Demo_Attractions.json')
const seed=local('../../../../packages/test-fixtures/data/Seed_Data.json')
const names:string[]=local('../../../../packages/contracts/spec/openapi.json').components.schemas.Attribute.properties.attribute.enum
type Image={id:string,file:string,alt:string,sourceUrl:string,licenseNote:string}
// Simulated surcharges on real Vietnamese holidays. Lunar dates are for 2027.
const tet=(day:number):[string,string,number]=>['2027-02-'+String(day).padStart(2,'0'),'Tết Nguyên đán',60]
const holidays:[string,string,number][]=[['2026-12-31','Tết Dương lịch',40],['2027-01-01','Tết Dương lịch',40],...[5,6,7,8,9,10].map(tet),
  ['2027-02-14','Lễ Tình nhân',30],['2027-04-16','Giỗ Tổ Hùng Vương',35],['2027-04-30','Ngày Giải phóng miền Nam',45],['2027-05-01','Quốc tế Lao động',45],
  ['2027-09-02','Quốc khánh',45]]
const time=(value:string)=>new Date('1970-01-01T'+value+':00Z')
const photo=({id,file,alt,sourceUrl,licenseNote}:Image)=>({id,version:1,alt,sourceUrl,licenseNote,objectKey:'catalog/demo/'+file})
// Extra local demo places on top of seedCatalog. Kept apart so frozen test fixtures stay exact.
// Safe to run again: holds, bookings and edited rules are kept. Nightly prices follow room_pricing and holiday.
export async function seedDemoPlaces(db:PrismaClient,nights=90){
  return db.$transaction(async tx=>{
    const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
    const dates=Array.from({length:nights},(_,i)=>new Date(today.getTime()+i*86400000))
    const dalat=seed.idMap['DL-DEMO'],defaults=seed.hotelDefaults,skipDuplicates=true
    const cities:Record<string,string>={dalat}
    for(const {key,...city} of places.locations){
      cities[key]=city.id
      await tx.location.createMany({skipDuplicates,data:[{...city,timezone:'Asia/Ho_Chi_Minh'}]})
    }
    for(const {rooms,location,...hotel} of places.hotels){
      const locationId=cities[location]
      await tx.hotel.createMany({skipDuplicates,data:[{...defaults,...hotel,locationId,
        checkInTime:time(defaults.checkInTime),checkOutTime:time(defaults.checkOutTime)}]})
      for(const room of rooms){
        const roomId=room.id
        await tx.roomType.createMany({skipDuplicates,data:[{id:roomId,hotelId:hotel.id,name:room.name,capacity:room.capacity,
          policyId:seed.idMap[room.policy],policyVersion:1}]})
        await tx.roomAttribute.createMany({skipDuplicates,data:names.map(attribute=>{
          const value=room.attributes.includes(attribute)?true:null
          return {roomId,attribute,value,provenance:value?'CATALOG_VERIFIED':'UNKNOWN',version:1,sourceNote:'Demo_Places.json / mô phỏng'}
        })})
        await giveBeds(tx,roomId,photoBeds[room.images[0].file])
        await tx.roomImage.createMany({skipDuplicates,data:room.images.map((image:Image)=>({...photo(image),roomId}))})
        await tx.inventoryDay.createMany({skipDuplicates,data:dates.map(date=>({roomId,date,capacity:seed.inventoryDefaultCapacity}))})
        // Monday to Thursday stay near the base price. Friday to Sunday cost more. Edit these rows, then run update-prices.mjs.
        await tx.roomPricing.createMany({skipDuplicates,data:[{roomId,baseVnd:room.nightlyVnd,weekdayPercent:[10,0,-5,0,5,15,25]}]})
      }
    }
    await tx.holiday.createMany({skipDuplicates,data:holidays.map(([date,name,surchargePercent])=>({date:new Date(date),name,surchargePercent}))})
    await applyPrices(tx,nights)
    for(const {images,openTime,closeTime,...restaurant} of places.restaurants){
      await tx.restaurant.createMany({skipDuplicates,data:[{...restaurant,locationId:dalat,openTime:time(openTime),closeTime:time(closeTime)}]})
      await tx.restaurantImage.createMany({skipDuplicates,data:images.map((image:Image)=>({...photo(image),restaurantId:restaurant.id}))})
    }
    // Attractions are suggestions only. Edited rows and coordinates are kept.
    for(const {images,...sight} of sights.attractions){
      await tx.attraction.createMany({skipDuplicates,data:[{...sight,openRanges:sight.openRanges??undefined,locationId:dalat,checkedOn:new Date(sights.checkedOn)}]})
      await tx.attractionImage.createMany({skipDuplicates,data:images.map((image:Image)=>({...photo(image),attractionId:sight.id}))})
    }
    for(const {id,...point} of sights.hotelPoints)await tx.hotel.updateMany({where:{id,latitude:null},data:point})
    // Positions loaded before the source was kept.
    for(const {id,pointSource,latitude,longitude} of sights.hotelPoints)await tx.hotel.updateMany({where:{id,pointSource:null,latitude,longitude},data:{pointSource}})
    for(const {location,source:_,...point} of sights.centers)await tx.location.updateMany({where:{label:location,centerName:null},data:point})
    // City covers prefer a photo of a building. Rows someone already chose are kept.
    await tx.$executeRaw`UPDATE location l SET cover_image_id=(SELECT i.id FROM room_image i JOIN room_type r ON r.id=i.room_id JOIN hotel h ON h.id=r.hotel_id
      WHERE h.location_id=l.id AND i.active ORDER BY i.alt LIKE h.name||' · %' DESC,i.object_key,i.id LIMIT 1)
      WHERE l.cover_image_id IS NULL OR EXISTS(SELECT 1 FROM room_image c JOIN room_type r ON r.id=c.room_id JOIN hotel h ON h.id=r.hotel_id WHERE c.id=l.cover_image_id AND c.alt NOT LIKE h.name||' · %')`
    // Photos loaded before their approved bytes were kept.
    for(const {imageId:id,sha256} of seed.approvedAssetBindings)if(id)await tx.roomImage.updateMany({where:{id,sha256:null},data:{sha256}})
    for(const {id,...point} of sights.restaurantPoints)await tx.restaurant.updateMany({where:{id,latitude:null},data:point})
    // House rules shown to guests. Only the two seeded texts are replaced, so later edits are kept.
    for(const {key,text} of places.policies)await tx.policy.updateMany({where:{id:seed.idMap[key],summary:seed.base.policies[key].summary},data:{summary:text}})
    // Simulated campaigns. Stop or change them by editing ad_campaign.
    // today is a calendar date. Local midnight in Vietnam is 7 hours earlier than UTC midnight.
    const midnight=new Date(+today-7*3600000)
    for(const {id,hotelId} of places.campaigns)await tx.adCampaign.createMany({skipDuplicates,data:[{id,hotelId,startsAt:midnight,endsAt:new Date(+midnight+180*86400000)}]})
    return {campaigns:places.campaigns.length,attractions:sights.attractions.length,version:places.version,locations:places.locations.length+1,hotels:places.hotels.length,rooms:places.hotels.flatMap((h:{rooms:unknown[]})=>h.rooms).length,
      restaurants:places.restaurants.length,through:dates.at(-1)!.toISOString().slice(0,10)}
  },{timeout:30000})
}
