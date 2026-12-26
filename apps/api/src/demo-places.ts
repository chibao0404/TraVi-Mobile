import {createRequire} from 'node:module'
import type {PrismaClient} from '@prisma/client'
const local=createRequire(import.meta.url)
const places=local('../../../packages/test-fixtures/data/Demo_Places.json')
const seed=local('../../../packages/test-fixtures/data/Seed_Data.json')
const names:string[]=local('../../../packages/contracts/spec/openapi.json').components.schemas.Attribute.properties.attribute.enum
type Image={id:string,file:string,alt:string,sourceUrl:string,licenseNote:string}
const time=(value:string)=>new Date('1970-01-01T'+value+':00Z')
const photo=({id,file,alt,sourceUrl,licenseNote}:Image)=>({id,version:1,alt,sourceUrl,licenseNote,objectKey:'catalog/demo/'+file})
// Extra local demo places on top of seedCatalog. Kept apart so frozen test fixtures stay exact.
// Safe to run again: existing rows, holds and bookings are never touched, only missing nights are added.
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
        await tx.roomImage.createMany({skipDuplicates,data:room.images.map((image:Image)=>({...photo(image),roomId}))})
        await tx.inventoryDay.createMany({skipDuplicates,data:dates.map(date=>({roomId,date,capacity:seed.inventoryDefaultCapacity}))})
        await tx.rateDay.createMany({skipDuplicates,data:dates.map(date=>({roomId,date,taxVnd:0,feeVnd:0,version:1,
          // Friday and Saturday nights cost 15% more, rounded to 10.000 ₫.
          baseVnd:[5,6].includes(date.getUTCDay())?Math.round(room.nightlyVnd*1.15/10000)*10000:room.nightlyVnd}))})
      }
    }
    for(const {images,openTime,closeTime,...restaurant} of places.restaurants){
      await tx.restaurant.createMany({skipDuplicates,data:[{...restaurant,locationId:dalat,openTime:time(openTime),closeTime:time(closeTime)}]})
      await tx.restaurantImage.createMany({skipDuplicates,data:images.map((image:Image)=>({...photo(image),restaurantId:restaurant.id}))})
    }
    return {version:places.version,locations:places.locations.length+1,hotels:places.hotels.length,rooms:places.hotels.flatMap((h:{rooms:unknown[]})=>h.rooms).length,
      restaurants:places.restaurants.length,through:dates.at(-1)!.toISOString().slice(0,10)}
  },{timeout:30000})
}
