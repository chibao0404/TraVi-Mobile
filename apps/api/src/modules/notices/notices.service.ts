import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readOnly,type Tx} from '../../core/transaction.js'
import {flashFeed} from '../flash-sales/flash-sales.service.js'

const DAY=86400000,keep=30*DAY,listSize=30
const titles:Record<string,string>={PENDING:'Đang chờ khách sạn xác nhận',CONFIRMED:'Đặt phòng đã được xác nhận',CANCELLED:'Đã hủy đặt phòng',
  REJECTED:'Khách sạn đã từ chối đặt phòng'}
const short=(d:Date)=>d.toISOString().slice(8,10)+'/'+d.toISOString().slice(5,7)
const hour=(iso:string)=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(iso))
/** Booking and sale notices are read from their own rows, so they can never disagree with them. The worker writes the weather ones. */
export async function noticeFeed(tx:Tx,ownerId:string,now=new Date()){
  const {noticesSeenAt}=await tx.appUser.findUniqueOrThrow({where:{id:ownerId},select:{noticesSeenAt:true}})
  const today=new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(now))
  const hotel={roomType:{select:{hotel:{select:{name:true}}}}} as const
  const changed=await tx.booking.findMany({where:{ownerId,updatedAt:{gte:new Date(+now-keep)}},include:hotel,orderBy:[{updatedAt:'desc'},{id:'asc'}],take:listSize})
  const soon=await tx.booking.findMany({where:{ownerId,status:'CONFIRMED',checkIn:{gte:today,lte:new Date(+today+3*DAY)}},include:hotel,orderBy:[{checkIn:'asc'},{id:'asc'}],take:listSize})
  const sales=(await flashFeed(tx,ownerId,now)).slots.filter(slot=>Date.parse(slot.startsAt)<=+now)
  const written=await tx.notification.findMany({where:{ownerId,kind:{not:'WATCH'},suppressedAt:null,deliverAt:{gte:new Date(+now-keep)}},orderBy:[{deliverAt:'desc'},{id:'asc'}],take:listSize+5})
  const targets=await tx.booking.findMany({where:{ownerId,status:{in:['PENDING','CONFIRMED']},id:{in:written.filter(x=>x.targetType==='BOOKING').map(x=>x.targetId)}},select:{id:true,roomType:{select:{hotel:{select:{name:true}}}}}})
  const hotels=new Map(targets.map(b=>[b.id,b.roomType.hotel.name]))
  // A warning about a booking that has ended helps nobody.
  const weather=written.filter(x=>x.targetType!=='BOOKING'||hotels.has(x.targetId)).map(x=>({id:'weather:'+x.id,kind:x.kind==='DAILY'?'DAILY_WEATHER':x.kind==='SEVERE'?'SEVERE_WEATHER':'WEATHER_ALERT',
    title:x.title,body:(hotels.has(x.targetId)?hotels.get(x.targetId)+' · ':'')+x.body,at:x.deliverAt,bookingId:hotels.has(x.targetId)?x.targetId:null}))
  const items=[
    ...weather.filter(x=>x.at<=now),
    ...changed.map(b=>({id:'booking:'+b.id+':'+b.version,kind:'BOOKING',title:titles[b.status]??'Đơn đặt phòng đã thay đổi',
      body:b.roomType.hotel.name+' · '+short(b.checkIn)+'–'+short(b.checkOut),at:b.updatedAt,bookingId:b.id as string|null})),
    ...soon.map(b=>{
      const days=Math.round((+b.checkIn-+today)/DAY)
      // 9:00 in Vietnam, three days before arrival. A later booking is reminded at once.
      const at=new Date(Math.max(+b.checkIn-3*DAY+2*3600000,+b.updatedAt))
      return {id:'trip:'+b.id,kind:'TRIP',title:days?'Còn '+days+' ngày nữa là nhận phòng':'Hôm nay bạn nhận phòng',
        body:b.roomType.hotel.name+' · Nhận phòng '+short(b.checkIn),at,bookingId:b.id as string|null}
    }).filter(x=>x.at<=now),
    ...sales.map(slot=>({id:'sale:'+slot.startsAt,kind:'FLASH_SALE',title:'Flash Sale đang diễn ra',
      body:'Giảm đến '+Math.max(...slot.items.map(x=>x.percentOff))+'% · '+slot.items.length+' lựa chọn · Kết thúc lúc '+hour(slot.endsAt),at:new Date(slot.startsAt),bookingId:null as string|null}))
  ].sort((a,b)=>+b.at-+a.at||a.id.localeCompare(b.id)).slice(0,listSize)
    .map(x=>({...x,at:x.at.toISOString(),unread:!noticesSeenAt||x.at>noticesSeenAt}))
  const upcoming=weather.filter(x=>x.at>now).sort((a,b)=>+a.at-+b.at).slice(0,5).map(({id,title,body,at})=>({id,title,body,at:at.toISOString()}))
  return {items,upcoming,unread:items.filter(x=>x.unread).length}
}
@Injectable()
export class NoticesService{
  constructor(private readonly db:PrismaClient){}
  feed(ownerId:string){return readOnly(this.db,tx=>noticeFeed(tx,ownerId))}
  /** Marks everything up to the newest notice the guest was shown. It never moves back or into the future. */
  async seen(ownerId:string,until:Date){
    const at=new Date(Math.min(+until,Date.now()))
    await this.db.appUser.updateMany({where:{id:ownerId,OR:[{noticesSeenAt:null},{noticesSeenAt:{lt:at}}]},data:{noticesSeenAt:at}})
    return this.feed(ownerId)
  }
}
