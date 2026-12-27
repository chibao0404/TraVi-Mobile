import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {invalid,missing} from '../../core/http.js'
import {clock,mutate,transaction} from '../../core/transaction.js'
import {reserve,transition} from './booking-lifecycle.js'
import {type RequestInput,requestsOf,sendRequest} from './booking-requests.js'
import {bookingView,detail,nights,quoteView} from './booking.view.js'
import {issue} from './quote-issue.js'

export type QuoteInput=Parameters<typeof issue>[2]
export type BookingInput=Parameters<typeof reserve>[2]
@Injectable()
export class BookingsService{
  constructor(private readonly db:PrismaClient){}
  // Single server process. Opaque handles expire closed on restart.
  private cursors=new Map<string,{ownerId:string,id:string,createdAt:Date,expires:number}>()
  quote(ownerId:string,key:string,input:QuoteInput){
    return mutate(this.db,ownerId,'CREATE_QUOTE',key,input,tx=>issue(tx,ownerId,input))
  }
  book(ownerId:string,key:string,input:BookingInput){
    return mutate(this.db,ownerId,'CREATE_BOOKING',key,input,tx=>reserve(tx,ownerId,input))
  }
  cancel(ownerId:string,key:string,input:{id:string,expectedVersion:number,reason:string|null}){
    return mutate(this.db,ownerId,'CANCEL_BOOKING',key,input,
      async tx=>(await transition(tx,input.id,input.expectedVersion,'CANCEL',ownerId))!)
  }
  async getQuote(ownerId:string,id:string){
    const row=await this.db.quote.findFirst({where:{ownerId,id},include:nights})
    if(!row||!row.contextId)return missing()
    return {quote:quoteView(row),now:await clock(this.db)}
  }
  async getBooking(ownerId:string,id:string){
    const row=await this.db.booking.findFirst({where:{ownerId,id},include:detail})
    if(!row)return missing()
    return {booking:bookingView(row,await clock(this.db)),version:row.version}
  }
  requests(ownerId:string,id:string){return requestsOf(this.db,ownerId,id)}
  send(ownerId:string,id:string,input:RequestInput){return transaction(this.db,tx=>sendRequest(tx,ownerId,id,input))}
  /** Tells the app what happened to a request whose answer it never received. */
  async outcome(ownerId:string,operation:string,key:string){
    const row=await this.db.requestKey.findUnique({where:{ownerId_operation_key:{ownerId,operation,key}}})
    if(!row)return missing()
    return {key,operation,state:row.state,bookingId:row.resourceId,errorCode:(row.responseJson as {error?:{code:string}})?.error?.code??null}
  }
  async list(ownerId:string,limit:number,cursor?:string){
    for(const [k,v] of this.cursors)if(v.expires<=Date.now())this.cursors.delete(k)
    const after=cursor?this.cursors.get(cursor):undefined
    if(cursor!==undefined&&after?.ownerId!==ownerId)invalid()
    const rows=await this.db.booking.findMany({where:{ownerId,...(after?{OR:[{createdAt:{lt:after.createdAt}},{createdAt:after.createdAt,id:{lt:after.id}}]}:{})},
      include:detail,take:limit+1,orderBy:[{createdAt:'desc'},{id:'desc'}]})
    const nextCursor=rows.length>limit?randomUUID():null
    if(nextCursor){
      const {id,createdAt}=rows[limit-1]
      this.cursors.set(nextCursor,{id,createdAt,ownerId,expires:Date.now()+300000})
    }
    const now=await clock(this.db)
    return {items:rows.slice(0,limit).map(row=>bookingView(row,now)),nextCursor}
  }
}
