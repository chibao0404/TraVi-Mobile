import type {Prisma} from '@prisma/client'

export type Cover={id:string,version:number,alt:string}
/** The photo of each building. A hotel is known by it, and many cheap rooms share one interior photo. */
export async function coversOf(tx:Prisma.TransactionClient,hotelIds:string[]){
  const images=await tx.roomImage.findMany({where:{active:true,roomType:{active:true,hotelId:{in:hotelIds}}},orderBy:{id:'asc'},
    select:{id:true,version:true,alt:true,roomType:{select:{hotelId:true,hotel:{select:{name:true}}}}}})
  const covers=new Map<string,Cover>()
  for(const {roomType:{hotelId,hotel},...image} of images)
    if(!covers.has(hotelId)&&image.alt.startsWith(hotel.name+' · '))covers.set(hotelId,image)
  return covers
}
