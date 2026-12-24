import {Controller,Get,Post,HttpCode,Param,Query,Req,Body,UseGuards,HttpException} from '@nestjs/common'
import {PrismaClient,type Prisma} from '@prisma/client'
import {createHash,randomUUID} from 'node:crypto'
import {latestContinuation,Guard,fail,envelope,schemas,matches} from './identity.js'

type Tx=Prisma.TransactionClient
type QueryParams=Record<string,string|string[]>
type Criteria={locationId:string,checkIn:string,checkOut:string,guests:number,budgetTotalVnd:number|null,
  mandatory:string[],preferences:{attribute:string,value:boolean,source:string,analysisId:string|null}[],sort:string}
const include={hotel:true,policy:true,roomAttribute:true,roomImage:{where:{active:true},orderBy:{id:'asc'}}} as const
type Row=Prisma.RoomTypeGetPayload<{include:typeof include}>
const invalid=(field:string):never=>fail(400,'INVALID_INPUT',field)
function uuid(id:string){
  if(!matches({type:'string',format:'uuid'},id))invalid('id')
  return id
}
function integer(v:unknown,field:string,min=1,max=2147483647){
  if(typeof v!=='string'||!/^\d+$/.test(v)||+v<min||+v>max)return invalid(field)
  return +v
}
function pageArgs(q:QueryParams,cap:number){
  if(q.cursor!==undefined&&(typeof q.cursor!=='string'||!q.cursor||q.cursor.length>512))invalid('cursor')
  return {limit:q.limit===undefined?20:integer(q.limit,'limit',1,cap),cursor:q.cursor as string|undefined}
}
function parse(q:QueryParams){
  for(const key of Object.keys(q))if(!Object.hasOwn(schemas.Criteria.properties,key)&&!['cursor','limit','contextRevision'].includes(key))invalid(key.slice(0,80))
  const list=(key:string)=>[q[key]??[]].flat()
  return {locationId:q.locationId,checkIn:q.checkIn,checkOut:q.checkOut,sort:q.sort??'RELEVANCE',
    guests:integer(q.guests,'guests',1,20),budgetTotalVnd:q.budgetTotalVnd===undefined?null:integer(q.budgetTotalVnd,'budgetTotalVnd',0,Number.MAX_SAFE_INTEGER),
    mandatory:list('mandatory'),preferences:list('preferences').map(attribute=>({attribute,value:true,source:'FORM',analysisId:null}))}
}
export function validate(value:unknown):asserts value is Criteria{
  const c=value as Criteria
  for(const [field,rule] of Object.entries(schemas.Criteria.properties)){
    if(!matches(rule,c[field as keyof Criteria]))invalid(field)
  }
  for(const key of ['locationId','checkIn','checkOut','guests'] as const)if(!c[key])invalid(key)
  if(new Set(c.mandatory).size!==c.mandatory.length)invalid('mandatory')
  if(new Set(c.preferences.map(x=>x.attribute)).size!==c.preferences.length||
    c.preferences.some(p=>!p.value&&c.mandatory.includes(p.attribute)))invalid('preferences')
  const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
  if(nights<1||nights>366)invalid('checkOut')
}
const time=(d:Date)=>d.toISOString().slice(11,16)
function room(r:Row){
  const {id,hotelId,name,description,capacity,version,active,policy}=r
  return {id,hotelId,name,description,capacity,version,active,demo:r.hotel.demo,
    policy:{...policy,cancelBeforeLocalTime:time(policy.cancelBeforeLocalTime)},
    attributes:r.roomAttribute.map(({attribute,value,version,provenance})=>({attribute,value,version,provenance})),
    images:r.roomImage.map(({id,roomId,version,alt})=>({id,roomId,version,alt,url:'asset://'+id,urlExpiresAt:new Date(Date.now()+300000).toISOString()}))}
}
function money(n:bigint){
  if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))fail(503,'SERVICE_UNAVAILABLE')
  return Number(n)
}
export async function rank(tx:Tx,c:Criteria){
  const date={gte:new Date(c.checkIn),lt:new Date(c.checkOut)}
  const count=(+date.lt- +date.gte)/86400000
  const rows=await tx.roomType.findMany({where:{active:true,capacity:{gte:c.guests},hotel:{locationId:c.locationId}},
    include:{...include,rateDay:{where:{date},orderBy:{date:'asc'}},inventoryDay:{where:{date}}}})
  const stamp=new Date().toISOString()
  const cards=rows.flatMap(r=>{
    if(r.rateDay.length!==count||r.inventoryDay.length!==count){
      console.warn('catalog.incomplete_nights',{room:r.id,count,rates:r.rateDay.length,inventory:r.inventoryDay.length})
      return []
    }
    if(r.inventoryDay.some(d=>d.capacity<=d.held+d.confirmed))return []
    const attributes=new Map(r.roomAttribute.map(a=>[a.attribute,a]))
    if(!c.mandatory.every(k=>attributes.get(k)?.value===true&&attributes.get(k)?.provenance==='CATALOG_VERIFIED'))return []
    const nights=r.rateDay.map(d=>({date:d.date.toISOString().slice(0,10),baseVnd:money(d.baseVnd),taxVnd:money(d.taxVnd),
      feeVnd:money(d.feeVnd),totalVnd:money(d.baseVnd+d.taxVnd+d.feeVnd),rateVersion:d.version}))
    const totalVnd=money(nights.reduce((sum,d)=>sum+BigInt(d.totalVnd),0n))
    if(c.budgetTotalVnd!==null&&totalVnd>c.budgetTotalVnd)return []
    const matched:string[]=[],unmatched:string[]=[],unknown:string[]=[]
    for(const {attribute,value} of c.preferences){
      const a=attributes.get(attribute)
      if(!a||a.value===null||!(a.provenance==='CATALOG_VERIFIED'||a.provenance==='CURATED_VISUAL'&&
        ['wood_material','large_window','minimalist_style'].includes(attribute)))unknown.push(attribute)
      else (a.value===value?matched:unmatched).push(attribute)
    }
    return [{room:room(r),hotelName:r.hotel.name,availabilityCheckedAt:stamp,matched,unmatched,unknown,
      price:{currency:'VND',includesTaxAndFees:'YES',pricedAt:stamp,nights,totalVnd}}]
  })
  return cards.sort((a,b)=>{
    const cost=a.price.totalVnd-b.price.totalVnd,score=b.matched.length-a.matched.length
    return (c.sort==='PRICE_ASC'?cost||score:score||a.unknown.length-b.unknown.length||cost)||a.room.id.localeCompare(b.room.id)
  })
}
type Snapshot={id:string,items:Awaited<ReturnType<typeof rank>>,expiresAt:Date}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
@Controller('api/v1')
export class CatalogController{
  constructor(private readonly db:PrismaClient){}
  // Single fixture process. Opaque handles expire closed on restart.
  private pages=new Map<string,{key:string,snapshot:Snapshot,offset:number}>()
  private locationsPage=new Map<string,{after:string,expires:number}>()
  private async read<T>(work:(tx:Tx)=>Promise<T>){
    try{return await this.db.$transaction(work,{isolationLevel:'RepeatableRead'})}
    catch(e){if(e instanceof HttpException)throw e
      fail(503,'SERVICE_UNAVAILABLE')}
  }
  @Get('locations')
  locations(@Query() q:QueryParams){
    const {limit,cursor}=pageArgs(q,50)
    const after=cursor?this.locationsPage.get(cursor):undefined
    if(cursor&&(!after||after.expires<=Date.now()))invalid('cursor')
    return this.read(async tx=>{
      const rows=await tx.location.findMany({where:after?{id:{gt:after.after}}:{},orderBy:{id:'asc'},take:limit+1})
      const items=rows.slice(0,limit)
      const nextCursor=rows.length>limit?randomUUID():null
      if(nextCursor)this.locationsPage.set(nextCursor,{after:items.at(-1)!.id,expires:Date.now()+300000})
      return envelope({items,nextCursor})
    })
  }
  @Get('hotels/:id')
  hotel(@Param('id') id:string){
    return this.read(async tx=>{
      const hotel=await tx.hotel.findUnique({where:{id:uuid(id)},include:{location:true,roomType:{where:{active:true},select:{id:true},orderBy:{id:'asc'},take:100}}})
      if(!hotel)return fail(404,'NOT_FOUND')
      const {roomType,...data}=hotel
      return envelope({...data,checkInTime:time(data.checkInTime),checkOutTime:time(data.checkOutTime),roomIds:roomType.map(r=>r.id)},data.version)
    })
  }
  @Get('rooms/:id')
  detail(@Param('id') id:string){
    return this.read(async tx=>{
      const row=await tx.roomType.findFirst({where:{id:uuid(id),active:true},include})
      if(!row)return fail(404,'NOT_FOUND')
      return envelope(room(row),row.version)
    })
  }
  @Get('rooms')
  search(@Query() q:QueryParams){
    const criteria=parse(q),revision=integer(q.contextRevision,'contextRevision')
    const {cursor,limit}=pageArgs(q,20)
    validate(criteria)
    return this.read(tx=>this.results(tx,criteria,revision,limit,cursor??null,null,null))
  }
  @Post('contexts/:id/search') @HttpCode(200) @UseGuards(Guard)
  context(@Req() req:{user:{id:string}},@Param('id') id:string,@Body() body:{expectedRevision:number,limit:number,cursor:string|null,continuationTurnId?:string}){
    if(!body||Object.keys(body).length!==(Object.hasOwn(body,'continuationTurnId')?4:3)||!Number.isInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>2147483647)invalid('expectedRevision')
    if(!Number.isInteger(body.limit)||body.limit<1||body.limit>20)invalid('limit')
    if(body.cursor!==null&&(typeof body.cursor!=='string'||!body.cursor||body.cursor.length>512))invalid('cursor')
    return this.read(async tx=>{
      const ownerId=req.user.id
      const ctx=await tx.searchContext.findFirst({where:{id:uuid(id),ownerId,expiresAt:{gt:new Date()}}})
      if(!ctx)return fail(404,'NOT_FOUND')
      if(ctx.revision!==body.expectedRevision)fail(409,'CONTEXT_STALE')
      const criteria=ctx.criteria
      validate(criteria)
      if(!Object.hasOwn(body,'continuationTurnId'))return this.results(tx,criteria,ctx.revision,body.limit,body.cursor,ownerId,id)
      if(body.cursor!==null||body.limit!==20)invalid('cursor')
      const turn=await latestContinuation(tx,ownerId,id,uuid(body.continuationTurnId!))
      const answer=turn.validatedResponse as any
      const display=answer.displayV1
      if(!display.resume||display.ackRevision!==ctx.revision||display.result)fail(409,'CONTEXT_STALE')
      const page=await this.results(tx,criteria,ctx.revision,body.limit,null,ownerId,id)
      const {resultSetId,expiresAt,items}=page.data as {resultSetId:string,expiresAt:Date,items:Snapshot["items"]}
      const result={resultSetId,expiresAt:expiresAt.toISOString(),items:items.slice(0,3)}
      const update=await tx.conversationTurn.updateMany({where:{id:turn.id,ownerId,contextId:id,
        validatedResponse:{equals:answer},expiresAt:{gt:new Date()}},
        data:{validatedResponse:{...answer,displayV1:{...display,result:JSON.parse(JSON.stringify(result))}}}})
      if(update.count!==1)fail(409,'CONTEXT_STALE')
      return page
    })
  }
  private async results(tx:Tx,criteria:Criteria,contextRevision:number,limit:number,cursor:string|null,ownerId:string|null,contextId:string|null){
    const loc=await tx.location.findUnique({where:{id:criteria.locationId}})
    if(!loc)return fail(404,'NOT_FOUND')
    if(criteria.checkIn<new Intl.DateTimeFormat('sv-SE',{timeZone:loc.timezone}).format(Date.now()))invalid('checkIn')
    const key=hash({criteria,contextRevision,contextId,ownerId})
    for(const [token,p] of this.pages)if(+p.snapshot.expiresAt<=Date.now())this.pages.delete(token)
    let snapshot:Snapshot,offset=0
    if(cursor){
      const page=this.pages.get(cursor)
      if(!page||page.key!==key)return fail(409,'RESULT_SET_EXPIRED')
      snapshot=page.snapshot
      offset=page.offset
      if(!await tx.resultSet.count({where:{id:snapshot.id,ownerId,contextId,contextRevision,expiresAt:{gt:new Date()}}}))fail(409,'RESULT_SET_EXPIRED')
    }else{
      const items=await rank(tx,criteria)
      snapshot={id:randomUUID(),items,expiresAt:new Date(Date.now()+300000)}
      await tx.resultSet.create({data:{id:snapshot.id,expiresAt:snapshot.expiresAt,ownerId,contextId,contextRevision,
        criteria,fingerprint:hash({key,items}),roomIds:items.map(x=>x.room.id)}})
    }
    const end=offset+limit,nextCursor=end<snapshot.items.length?randomUUID():null
    if(nextCursor)this.pages.set(nextCursor,{key,snapshot,offset:end})
    return envelope({resultSetId:snapshot.id,criteria,contextRevision,items:snapshot.items.slice(offset,end),nextCursor,expiresAt:snapshot.expiresAt},contextRevision)
  }
}
