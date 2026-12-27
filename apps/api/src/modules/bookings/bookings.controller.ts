import {Body,Controller,Get,Headers,HttpCode,Param,Post,Query,Req,UseGuards} from '@nestjs/common'
import {matches,schemas} from '../../core/contract.js'
import {envelope,invalid} from '../../core/http.js'
import {body,registered,resourceId,type SignedIn} from '../../core/request.js'
import {checkKey} from '../../core/transaction.js'
import {Guard} from '../identity/auth.guard.js'
import type {RequestInput} from './booking-requests.js'
import {type BookingInput,BookingsService,type QuoteInput} from './bookings.service.js'

const uuid=(value:unknown)=>resourceId(value).toLowerCase()
@Controller('api/v1')
@UseGuards(Guard)
export class BookingsController{
  constructor(private readonly bookings:BookingsService){}
  @Post('quotes')
  quote(@Req() req:SignedIn,@Body() input:QuoteInput,@Headers('idempotency-key') key:string){
    const ownerId=registered(req)
    body(schemas.QuoteRequest,input)
    // The matcher only looks inside required fields.
    if(Object.hasOwn(input,'rooms')){body(schemas.QuoteRequest.properties.rooms,input.rooms);if(!input.rooms!.length)invalid()}
    return this.bookings.quote(ownerId,key,{...input,contextId:uuid(input.contextId),roomId:uuid(input.roomId),stayId:input.stayId&&uuid(input.stayId),
      ...(input.rooms?{rooms:input.rooms.map(r=>({roomId:uuid(r.roomId),quantity:r.quantity}))}:{})})
  }
  @Get('quotes/:id')
  async getQuote(@Req() req:SignedIn,@Param('id') id:string){
    const {quote,now}=await this.bookings.getQuote(registered(req),uuid(id))
    return {...envelope(quote),sourceTime:now.toISOString()}
  }
  @Post('bookings')
  book(@Req() req:SignedIn,@Body() input:BookingInput,@Headers('idempotency-key') key:string){
    const ownerId=registered(req)
    body(schemas.BookingRequest,input)
    return this.bookings.book(ownerId,key,{...input,quoteId:uuid(input.quoteId)})
  }
  @Post('bookings/:id/cancel') @HttpCode(200)
  cancel(@Req() req:SignedIn,@Param('id') raw:string,@Body() b:{expectedVersion:number,reason:string|null},@Headers('idempotency-key') key:string){
    const ownerId=registered(req),id=uuid(raw)
    if(!b||Object.keys(b).length!==2||!Object.hasOwn(b,'reason')||!matches(schemas.CancelRequest.properties.expectedVersion,b.expectedVersion)||
      b.reason!==null&&typeof b.reason!=='string')invalid()
    const reason=b.reason===null?null:b.reason.trim().normalize('NFC')
    if(reason&&Array.from(reason).length>250)invalid()
    return this.bookings.cancel(ownerId,key,{id,expectedVersion:b.expectedVersion,reason})
  }
  @Get('booking-requests/:key')
  async outcome(@Req() req:SignedIn,@Param('key') key:string,@Query() q:{operation:string}){
    const ownerId=registered(req)
    checkKey(key)
    if(Object.keys(q).length!==1||!matches(schemas.RequestOutcome.properties.operation,q.operation))invalid()
    return envelope(await this.bookings.outcome(ownerId,q.operation,key))
  }
  @Get('bookings/:id/requests')
  async requests(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.bookings.requests(registered(req),uuid(id)))}
  @Post('bookings/:id/requests') @HttpCode(200)
  async send(@Req() req:SignedIn,@Param('id') id:string,@Body() input:RequestInput){
    const ownerId=registered(req)
    body(schemas.BookingRequestInput,input)
    return envelope(await this.bookings.send(ownerId,uuid(id),input))
  }
  @Get('bookings/:id')
  async getBooking(@Req() req:SignedIn,@Param('id') id:string){
    const {booking,version}=await this.bookings.getBooking(registered(req),uuid(id))
    return envelope(booking,version)
  }
  @Get('bookings')
  async list(@Req() req:SignedIn,@Query() q:{cursor?:string,limit?:string}){
    const ownerId=registered(req),limit=q.limit===undefined?20:Number(q.limit)
    if(Object.keys(q).some(k=>!['cursor','limit'].includes(k))||q.limit!==undefined&&(typeof q.limit!=='string'||!/^\d+$/.test(q.limit))||
      limit<1||limit>50)invalid()
    return envelope(await this.bookings.list(ownerId,limit,q.cursor))
  }
}
