import type {PrismaClient} from '@prisma/client'
import {createRequire} from 'node:module'

export const guides=createRequire(import.meta.url)('../../../../packages/test-fixtures/data/City_Guides.json')
const time=(value:string)=>new Date('1970-01-01T'+value+':00Z')
/** Sights and places to eat outside Đà Lạt, so a trip can be planned in every city. Safe to run again: edited rows are kept. */
export async function seedCityGuides(db:PrismaClient){
  return db.$transaction(async tx=>{
    const cities=new Map((await tx.location.findMany({select:{id:true,label:true}})).map(l=>[l.label,l.id])),skipDuplicates=true
    const at=(label:string)=>cities.get(label)??(()=>{throw Error('Unknown city '+label)})()
    const checkedOn=new Date(guides.checkedOn)
    const sights=await tx.attraction.createMany({skipDuplicates,data:guides.attractions.map(({location,openRanges,...sight}:any)=>
      ({...sight,openRanges:openRanges??undefined,locationId:at(location),checkedOn}))})
    const food=await tx.restaurant.createMany({skipDuplicates,data:guides.restaurants.map(({location,openTime,closeTime,source:_,...place}:any)=>
      ({...place,locationId:at(location),openTime:time(openTime),closeTime:time(closeTime)}))})
    return {newSights:sights.count,newRestaurants:food.count}
  })
}
