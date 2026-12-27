import {Injectable} from '@nestjs/common'
import {type PriceWatch,PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fail,missing} from '../../core/http.js'
import {money} from '../../core/money.js'
import {transaction,type Tx} from '../../core/transaction.js'
import {iso,stayPrice} from './price-check.js'

export type WatchInput={roomId:string,checkIn:string,checkOut:string}
const most=20,longest=30
const names={roomType:{select:{name:true,hotel:{select:{name:true,locationId:true,location:{select:{label:true}}}}}}} as const
type Row=PriceWatch&{roomType:{name:string,hotel:{name:string,locationId:string,location:{label:string}}}}
const view=(w:Row)=>({id:w.id,roomId:w.roomId,roomName:w.roomType.name,hotelName:w.roomType.hotel.name,locationId:w.roomType.hotel.locationId,city:w.roomType.hotel.location.label,checkIn:iso(w.checkIn),checkOut:iso(w.checkOut),
  startVnd:money(w.startVnd),lastVnd:money(w.lastVnd),roomsLeft:w.lastLeft})
/** Starts to follow a room, or returns the watch that is already there. Shared by the API and the assistant. */
export async function watchPrice(tx:Tx,ownerId:string,{roomId,checkIn,checkOut}:WatchInput){
  const from=new Date(checkIn),to=new Date(checkOut),nights=(+to- +from)/86400000
  if(nights<1||nights>longest||checkIn<new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date()))fail(400,'INVALID_INPUT')
  const key={ownerId_roomId_checkIn_checkOut:{ownerId,roomId,checkIn:from,checkOut:to}}
  const kept=await tx.priceWatch.findUnique({where:key,include:names})
  if(kept)return view(kept)
  await tx.$queryRaw`SELECT id FROM app_user WHERE id=${ownerId}::uuid FOR UPDATE`
  if(await tx.priceWatch.count({where:{ownerId}})>=most)fail(429,'RATE_LIMITED')
  const now=await stayPrice(tx,ownerId,roomId,from,to)
  if(!now)return missing()
  await tx.priceWatch.createMany({skipDuplicates:true,data:[{id:randomUUID(),ownerId,roomId,checkIn:from,checkOut:to,startVnd:now.totalVnd,lastVnd:now.totalVnd,lastLeft:now.left}]})
  return view(await tx.priceWatch.findUniqueOrThrow({where:key,include:names}))
}
@Injectable()
export class PriceWatchService{
  constructor(private readonly db:PrismaClient){}
  async list(ownerId:string){
    return {items:(await this.db.priceWatch.findMany({where:{ownerId},include:names,orderBy:[{checkIn:'asc'},{id:'asc'}],take:most})).map(view)}
  }
  add(ownerId:string,input:WatchInput){return transaction(this.db,tx=>watchPrice(tx,ownerId,input))}
  /** Stopping twice is not an error. */
  async stop(ownerId:string,id:string){
    await this.db.priceWatch.deleteMany({where:{id,ownerId}})
    return this.list(ownerId)
  }
}
