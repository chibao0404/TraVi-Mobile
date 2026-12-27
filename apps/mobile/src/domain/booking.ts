import type {RoomPick} from './catalog'
import type {Criteria} from './criteria'

type QuoteBody={contextId:string,contextRevision:number,roomId:string,stayId:string|null,expectedStayRevision:number|null,rooms?:RoomPick[]}
type CreateBody={quoteId:string,contextRevision:number,acceptedPolicyVersion:number}
export type RequestIntent={key:string}&(
  {operation:'CREATE_QUOTE',body:QuoteBody}|
  {operation:'CREATE_BOOKING',body:CreateBody}|
  {operation:'CANCEL_BOOKING',id:string,body:{expectedVersion:number,reason:null}})
type Snapshot={id:string,roomId:string,rooms?:{roomId:string,name:string,quantity:number,capacity:number,guests:number,totalVnd:number,percentOff?:number,originalTotalVnd?:number}[],stayId:string|null,criteria:Criteria,
  price:{totalVnd:number,flashSale?:{id:string,percentOff:number,endsAt:string,originalTotalVnd:number,nights:{date:string,originalTotalVnd:number}[]},nights:{date:string,baseVnd:number,taxVnd:number,feeVnd:number,totalVnd:number}[]},
  policy:{summary:string,version:number,cancelPending:boolean,cancelConfirmed:boolean,cancelBeforeLocalTime:string}}
export type Quote=Snapshot&{contextId:string,contextRevision:number,stayRevision:number|null,issuedAt:string,expiresAt:string}
export type Booking=Snapshot&{version:number,status:'PENDING'|'CONFIRMED'|'CANCELLED'|'REJECTED',
  pendingExpiresAt:string|null,cancelAllowed:boolean,cancelDeniedReason:string|null,createdAt:string,updatedAt:string,
  /** The hotel's own hours on the day of arrival and of departure. */
  checkInAt:string,checkOutAt:string,
  room?:{name:string,hotelName:string,capacity:number,imageId:string|null}}
