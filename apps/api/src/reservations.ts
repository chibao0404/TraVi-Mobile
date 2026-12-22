import {Controller,UseGuards,Get,Post,Body,Headers,Req,Param,Query,HttpCode} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {Guard,fail,matches,schemas,envelope} from './identity.js'
import {checkKey,mutate,issue,reserve,transition,bookingView,quoteView,detail,nights,clock} from './booking-domain.js'

type Request={user:{kind:string,id:string}}
function owner(req:Request){
  if(req.user.kind!=='REGISTERED')fail(403,'REGISTERED_REQUIRED')
  return req.user.id
}
function uuid(value:string){
  if(!matches({type:'string',format:'uuid'},value))fail(400,'INVALID_INPUT')
  return value.toLowerCase()
}
function bodyOf(rule:unknown,body:unknown){
  if(!matches(rule,body))fail(400,'INVALID_INPUT')
}
@Controller('api/v1')
@UseGuards(Guard)
export class Reservations{
  constructor(private readonly db:PrismaClient){}
  @Post('quotes')
  quote(@Req() req:Request,@Body() input:Parameters<typeof issue>[2],@Headers('idempotency-key') key:string){
    const uid=owner(req)
    bodyOf(schemas.QuoteRequest,input)
    const b={...input,contextId:uuid(input.contextId),roomId:uuid(input.roomId),stayId:input.stayId&&uuid(input.stayId)}
    return mutate(this.db,uid,'CREATE_QUOTE',key,b,tx=>issue(tx,uid,b))
  }
  @Get('quotes/:id')
  async offer(@Req() req:Request,@Param('id') raw:string){
    const q=await this.db.quote.findFirst({where:{ownerId:owner(req),id:uuid(raw)},include:nights})
    if(!q||!q.contextId)fail(404,'NOT_FOUND')
    return {...envelope(quoteView(q)),sourceTime:(await clock(this.db)).toISOString()}
  }
  @Post('bookings')
  book(@Req() req:Request,@Body() input:Parameters<typeof reserve>[2],@Headers('idempotency-key') key:string){
    const uid=owner(req)
    bodyOf(schemas.BookingRequest,input)
    const b={...input,quoteId:uuid(input.quoteId)}
    return mutate(this.db,uid,'CREATE_BOOKING',key,b,tx=>reserve(tx,uid,b))
  }
  @Post('bookings/:id/cancel') @HttpCode(200)
  cancel(@Req() req:Request,@Param('id') raw:string,@Body() b:{expectedVersion:number,reason:string|null},@Headers('idempotency-key') key:string){
    const uid=owner(req),id=uuid(raw)
    if(!b||Object.keys(b).length!==2||!Object.hasOwn(b,'reason')||!matches(schemas.CancelRequest.properties.expectedVersion,b.expectedVersion)||
      b.reason!==null&&typeof b.reason!=='string')fail(400,'INVALID_INPUT')
    const reason=b.reason===null?null:b.reason.trim().normalize('NFC')
    if(reason&&Array.from(reason).length>250)fail(400,'INVALID_INPUT')
    return mutate(this.db,uid,'CANCEL_BOOKING',key,{id,expectedVersion:b.expectedVersion,reason},
      async tx=>(await transition(tx,id,b.expectedVersion,'CANCEL',uid))!)
  }
  @Get('booking-requests/:key')
  async lookup(@Req() req:Request,@Param('key') key:string,@Query() q:{operation:string}){
    const ownerId=owner(req),{operation}=q
    checkKey(key)
    if(Object.keys(q).length!==1||!matches(schemas.RequestOutcome.properties.operation,operation))fail(400,'INVALID_INPUT')
    const row=await this.db.requestKey.findUnique({where:{ownerId_operation_key:{ownerId,operation,key}}})
    if(!row)fail(404,'NOT_FOUND')
    return envelope({key,operation,state:row.state,bookingId:row.resourceId,errorCode:(row.responseJson as {error?:{code:string}})?.error?.code??null})
  }
  @Get('bookings/:id')
  async read(@Req() req:Request,@Param('id') raw:string){
    const row=await this.db.booking.findFirst({where:{ownerId:owner(req),id:uuid(raw)},include:detail})
    if(!row)fail(404,'NOT_FOUND')
    return envelope(bookingView(row,await clock(this.db)),row.version)
  }
  private cursors=new Map<string,{ownerId:string,id:string,createdAt:Date,expires:number}>()
  @Get('bookings')
  async list(@Req() req:Request,@Query() q:{cursor?:string,limit?:string}){
    const ownerId=owner(req),limit=q.limit===undefined?20:Number(q.limit)
    if(Object.keys(q).some(k=>!['cursor','limit'].includes(k))||q.limit!==undefined&&(typeof q.limit!=='string'||!/^\d+$/.test(q.limit))||
      limit<1||limit>50)fail(400,'INVALID_INPUT')
    for(const [k,v] of this.cursors)if(v.expires<=Date.now())this.cursors.delete(k)
    const after=q.cursor?this.cursors.get(q.cursor):undefined
    if(q.cursor!==undefined&&after?.ownerId!==ownerId)fail(400,'INVALID_INPUT')
    const rows=await this.db.booking.findMany({where:{ownerId,...(after?{OR:[{createdAt:{lt:after.createdAt}},{createdAt:after.createdAt,id:{lt:after.id}}]}:{})},
      include:detail,take:limit+1,orderBy:[{createdAt:'desc'},{id:'desc'}]})
    const nextCursor=rows.length>limit?randomUUID():null
    if(nextCursor){
      const {id,createdAt}=rows[limit-1]
      this.cursors.set(nextCursor,{id,createdAt,ownerId,expires:Date.now()+300000})
    }
    const now=await clock(this.db)
    return envelope({items:rows.slice(0,limit).map(row=>bookingView(row,now)),nextCursor})
  }
}
