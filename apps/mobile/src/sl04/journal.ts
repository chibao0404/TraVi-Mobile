import type {Session,Criteria} from '../sl01/session'
type QuoteBody={contextId:string,contextRevision:number,roomId:string,stayId:string|null,expectedStayRevision:number|null}
type CreateBody={quoteId:string,contextRevision:number,acceptedPolicyVersion:number}
export type RequestIntent={key:string}&(
  {operation:'CREATE_QUOTE',body:QuoteBody}|
  {operation:'CREATE_BOOKING',body:CreateBody}|
  {operation:'CANCEL_BOOKING',id:string,body:{expectedVersion:number,reason:null}})
type Snapshot={id:string,roomId:string,stayId:string|null,criteria:Criteria,
  price:{totalVnd:number,nights:{date:string,baseVnd:number,taxVnd:number,feeVnd:number,totalVnd:number}[]},
  policy:{summary:string,version:number,cancelPending:boolean,cancelConfirmed:boolean,cancelBeforeLocalTime:string}}
export type Quote=Snapshot&{contextId:string,contextRevision:number,stayRevision:number|null,issuedAt:string,expiresAt:string}
export type Booking=Snapshot&{version:number,status:'PENDING'|'CONFIRMED'|'CANCELLED'|'REJECTED',
  pendingExpiresAt:string|null,cancelAllowed:boolean,cancelDeniedReason:string|null,updatedAt:string}
type Outcome={operation:string,key:string,state:'PROCESSING'|'FAILED'|'SUCCEEDED',bookingId:string|null,errorCode:string|null}
export const requestId=()=>Date.now().toString(36)+'_'+Array.from({length:3},()=>Math.random().toString(36).slice(2)).join('')
const definitive=new Set(['INVALID_INPUT','VERSION_STALE','CONTEXT_STALE','QUOTE_CHANGED','QUOTE_EXPIRED','QUOTE_USED',
  'ACTIVE_BOOKING_EXISTS','CANCEL_NOT_ALLOWED','AVAILABILITY_CHANGED','NOT_FOUND'])
const running=new WeakSet<Session>()
export class Journal{
  readonly uid:string
  readonly generation:number
  constructor(privateSession:Session){
    this.session=privateSession
    this.uid=privateSession.port.uid()??''
    this.generation=privateSession.generation
  }
  private session:Session
  private check(){
    if(!this.uid||this.session.verifiedBookingUid!==this.uid||this.session.port.uid()!==this.uid||this.session.generation!==this.generation)throw Error('obsolete')
  }
  async read():Promise<RequestIntent|null>{
    this.check()
    const raw=await this.session.port.load('booking.'+this.uid)
    this.check()
    return raw?JSON.parse(raw):null
  }
  private write(intent:RequestIntent|null){
    this.check()
    return this.session.savePrivate(this.uid,this.generation,'booking.'+this.uid,intent?JSON.stringify(intent):null)
  }
  async lookup(){
    const intent=await this.read()
    if(!intent||intent.operation==='CREATE_QUOTE')throw Error('pending')
    const reply=await this.session.request<Outcome>('booking-requests/'+intent.key+'?operation='+intent.operation)
    if(reply.key!==intent.key||reply.operation!==intent.operation||reply.state==='PROCESSING')throw Error('pending')
    this.check()
    if(reply.state!=='FAILED'&&(!reply.bookingId||reply.state!=='SUCCEEDED'||intent.operation==='CANCEL_BOOKING'&&intent.id!==reply.bookingId))throw Error('pending')
    // A concurrent resend may already have settled this record. Never erase a newer intent.
    if(running.has(this.session))throw Error('pending')
    running.add(this.session)
    try{
      if((await this.read())?.key!==intent.key)throw Error('obsolete')
      await this.write(null)
      if(reply.state==='FAILED')throw Error(reply.errorCode??'pending')
      return reply.bookingId!
    }finally{running.delete(this.session)}
  }
  async send(intent:RequestIntent,replay=false){
    this.check()
    if(running.has(this.session))throw Error('pending')
    running.add(this.session)
    try{
      const old=await this.read()
      if(old?!replay||JSON.stringify(old)!==JSON.stringify(intent):replay)throw Error('pending')
      const frozen:RequestIntent=old??JSON.parse(JSON.stringify(intent))
      const path=frozen.operation==='CREATE_QUOTE'?'quotes':frozen.operation==='CREATE_BOOKING'?'bookings':'bookings/'+frozen.id+'/cancel'
      // Probe before dispatch. An unreachable API does not create a queued mutation.
      await this.session.request('me')
      this.check()
      if(!old)await this.write(frozen)
      try{
        const row=await this.session.request<Quote|Booking>(path,'POST',frozen.body,frozen.key)
        if(!row.id||(frozen.operation==='CREATE_QUOTE'?!('expiresAt' in row):!('version' in row))||
          frozen.operation==='CANCEL_BOOKING'&&row.id!==frozen.id)throw Error('protocol')
        await this.write(null)
        return row
      }catch(e){
        if(definitive.has((e as Error).message))await this.write(null)
        throw e
      }
    }finally{running.delete(this.session)}
  }
}
