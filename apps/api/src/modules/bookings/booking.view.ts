import type {Prisma,Quote,QuoteNight} from '@prisma/client'
import {linesView} from '../catalog/combos.js'
import type {FlashPrice} from '../flash-sales/flash-sale.rules.js'

export type Order={quoteId:string,contextRevision:number,acceptedPolicyVersion:number}
export type Snapshot=Quote&{quoteNight:QuoteNight[]}
type Policy={cancelPending:boolean,cancelConfirmed:boolean,cancelBeforeLocalTime:string}
export const nights={quoteNight:{orderBy:{date:'asc'}}} as const
export const detail={weatherWatch:{select:{id:true}},roomType:{select:{hotel:{select:{location:{select:{timezone:true}}}}}}} as const
type Row=Prisma.BookingGetPayload<{include:typeof detail}>
export const day=(date:Date)=>date.toISOString().slice(0,10)
export const localDay=(now:Date,timeZone:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone}).format(now)
export function quoteView(q:Snapshot){
  const {id,roomId,stayId,stayRevision,contextId,contextRevision,criteriaSnapshot:criteria,policySnapshot:policy}=q
  const issuedAt=q.issuedAt.toISOString()
  const price={currency:'VND',includesTaxAndFees:'YES',pricedAt:issuedAt,totalVnd:Number(q.totalVnd),
    nights:q.quoteNight.map(n=>({date:day(n.date),baseVnd:Number(n.baseVnd),feeVnd:Number(n.feeVnd),taxVnd:Number(n.taxVnd),
      totalVnd:Number(n.baseVnd+n.feeVnd+n.taxVnd),rateVersion:n.rateVersion})),
    ...(q.flashSnapshot?{flashSale:q.flashSnapshot as FlashPrice}:{})}
  return {id,roomId,...(q.roomLines?{rooms:linesView(q.roomLines)}:{}),stayId,stayRevision,contextId,contextRevision,criteria,policy,price,issuedAt,expiresAt:q.expiresAt.toISOString(),holdsInventory:'NO',demo:true}
}

export function denial(b:Row,now:Date){
  const policy=b.policySnapshot as Policy
  if(b.status!=='PENDING'&&b.status!=='CONFIRMED')return 'Yêu cầu đã kết thúc.'
  if(b.pendingExpiresAt&&b.pendingExpiresAt<=now)return 'Đã hết thời gian xử lý.'
  if(day(b.checkIn)<=localDay(now,b.roomType.hotel.location.timezone))return 'Đã qua hạn hủy theo giờ địa phương.'
  if(!(b.status==='PENDING'?policy.cancelPending:policy.cancelConfirmed))return 'Chính sách không cho phép hủy ở trạng thái này.'
  return null
}
export function bookingView(b:Row,now:Date){
  const {id,roomId,stayId,version,status,criteriaSnapshot:criteria,priceSnapshot:price,policySnapshot:policy}=b
  const cancelDeniedReason=denial(b,now)
  return {id,version,status,roomId,...(b.roomLines?{rooms:linesView(b.roomLines)}:{}),stayId,criteria,price,policy,createdAt:b.createdAt.toISOString(),updatedAt:b.updatedAt.toISOString(),
    pendingExpiresAt:b.pendingExpiresAt?.toISOString()??null,cancelAllowed:!cancelDeniedReason,cancelDeniedReason,watchId:b.weatherWatch?.id??null,demo:true}
}
