import type {Prisma} from '@prisma/client'

type Tx=Prisma.TransactionClient
type Searched={locationId?:string,checkIn?:string|null,checkOut?:string|null,guests?:number|null,budgetTotalVnd?:number|null,
  mandatory?:string[],preferences?:{attribute:string,value:boolean}[]}
const add=(map:Map<string,number>,key:string|undefined,n:number)=>{if(key)map.set(key,(map.get(key)??0)+n)}
export const share=(map:Map<string,number>,key:string)=>(map.get(key)??0)/Math.max(1,...map.values())

/** What this guest's own searches, saved rooms and live bookings say about them. Shared by the home page and the
 * assistant, with the cities and wishes from their profile. Budget and guests come only from searches. It stays on the server: the
 * language model never receives it. */
export async function guestTaste(tx:Tx,ownerId:string){
  const searches=await tx.resultSet.findMany({where:{ownerId},orderBy:{expiresAt:'desc'},take:20,select:{criteria:true}})
  const home={select:{hotel:{select:{id:true,locationId:true}}}} as const
  const stays=await tx.stay.findMany({where:{ownerId,deletedAt:null},orderBy:{updatedAt:'desc'},take:20,select:{stayCandidate:{select:{roomType:home}}}})
  const bookings=await tx.booking.findMany({where:{ownerId,status:{in:['PENDING','CONFIRMED']}},orderBy:{createdAt:'desc'},take:20,select:{roomType:home}})
  const cities=new Map<string,number>(),wants=new Map<string,number>()
  let budget:number|undefined,guests:number|undefined
  searches.forEach((s,i)=>{
    const c=s.criteria as Searched,weight=1/(1+i/4)
    add(cities,c.locationId,weight)
    for(const k of new Set([...c.mandatory??[],...(c.preferences??[]).filter(p=>p.value).map(p=>p.attribute)]))add(wants,k,weight)
    const nights=c.checkIn&&c.checkOut?(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000:0
    if(c.budgetTotalVnd&&nights>0)budget??=c.budgetTotalVnd/nights
    if(c.guests)guests??=c.guests
  })
  const profile=await tx.guestProfile.findUnique({where:{ownerId},select:{cityIds:true,attributes:true}})
  for(const id of profile?.cityIds??[])add(cities,id,1)
  for(const k of profile?.attributes??[])add(wants,k,1)
  const saved=new Set<string>(),booked=new Set<string>()
  for(const {roomType:{hotel}} of stays.flatMap(s=>s.stayCandidate)){saved.add(hotel.id);add(cities,hotel.locationId,1)}
  for(const {roomType:{hotel}} of bookings){booked.add(hotel.id);add(cities,hotel.locationId,1)}
  return {cities,wants,budget,guests,saved,booked}
}
export type Taste=Awaited<ReturnType<typeof guestTaste>>
