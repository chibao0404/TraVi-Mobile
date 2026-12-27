import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {createHash,randomUUID} from 'node:crypto'
import {fail,missing} from '../../core/http.js'
import {readOnly,type Tx} from '../../core/transaction.js'
import {latestContinuation} from '../contexts/context.rules.js'
import {include,place,room,time} from './catalog.view.js'
import {comboCards,combos,type ComboCard,hotelCombos} from './combos.js'
import {type Criteria,invalid,uuid,validate} from './criteria.js'
import {toCenter} from './geo.js'
import {findPlaces} from './places.js'
import {rank} from './ranking.js'

export type ContextSearch={expectedRevision:number,limit:number,cursor:string|null,continuationTurnId?:string}
type Snapshot={id:string,items:ComboCard[],expiresAt:Date}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')

@Injectable()
export class CatalogService{
  constructor(private readonly db:PrismaClient){}
  // Single server process. Opaque handles expire closed on restart.
  private pages=new Map<string,{key:string,snapshot:Snapshot,offset:number}>()
  private locationPages=new Map<string,{after:string,expires:number}>()
  async locations(limit:number,cursor?:string){
    const after=cursor?this.locationPages.get(cursor):undefined
    if(cursor&&(!after||after.expires<=Date.now()))invalid('cursor')
    return readOnly(this.db,async tx=>{
      const rows=await tx.location.findMany({where:after?{id:{gt:after.after}}:{},orderBy:{id:'asc'},take:limit+1})
      const items=rows.slice(0,limit).map(place)
      const nextCursor=rows.length>limit?randomUUID():null
      if(nextCursor)this.locationPages.set(nextCursor,{after:items.at(-1)!.id,expires:Date.now()+300000})
      return {items,nextCursor}
    })
  }
  /** Finds a point to search around: a city, an attraction, a hotel or a restaurant. */
  places(text:string){
    return readOnly(this.db,async tx=>({items:await findPlaces(tx,text)}))
  }
  hotel(id:string){
    return readOnly(this.db,async tx=>{
      const hotel=await tx.hotel.findUnique({where:{id},include:{location:true,roomType:{where:{active:true},select:{id:true},orderBy:{id:'asc'},take:100}}})
      if(!hotel)return missing()
      // The coordinate source and the booking mode stay on the server.
      const {roomType,location,locationId:_city,latitude,longitude,pointSource:_source,bookingMode:_mode,centerRoadKm:_km,centerRoadSource:_road,stars:_stars,...data}=hotel
      // The position is public like the address. The app measures the guest's own distance on the phone.
      return {...data,latitude,longitude,location:place(location),centerName:location.centerName,distanceToCenterKm:toCenter(location,hotel),
        checkInTime:time(data.checkInTime),checkOutTime:time(data.checkOutTime),roomIds:roomType.map(r=>r.id)}
    })
  }
  /** Every room the hotel sells, priced now for the saved stay. A room without a price has no free night left. */
  hotelRooms(ownerId:string,contextId:string,hotelId:string){
    return readOnly(this.db,async tx=>{
      const ctx=await tx.searchContext.findFirst({where:{id:contextId,ownerId,expiresAt:{gt:new Date()}}})
      const hotel=await tx.hotel.findUnique({where:{id:hotelId},select:{locationId:true}})
      if(!ctx||!hotel)return missing()
      const criteria=ctx.criteria
      validate(criteria)
      const priced=await rank(tx,{...criteria,locationId:hotel.locationId,guests:1,budgetTotalVnd:null,mandatory:[]},ownerId)
      const offers=new Map(priced.map(item=>[item.room.id,item]))
      const rows=await tx.roomType.findMany({where:{hotelId,active:true},include,orderBy:[{capacity:'asc'},{id:'asc'}],take:100})
      // A reduced room must not hide below the ordinary ones.
      const reduced=(id:string)=>Number(!!offers.get(id)?.price.flashSale)
      const groups=await hotelCombos(tx,{...criteria,locationId:hotel.locationId},hotelId,ownerId)
      return {contextRevision:ctx.revision,...(groups.length?{combos:groups}:{}),rooms:rows.sort((a,b)=>reduced(b.id)-reduced(a.id)).map(row=>({room:room(row),offer:offers.get(row.id)??null}))}
    })
  }
  room(id:string){
    return readOnly(this.db,async tx=>{
      const row=await tx.roomType.findFirst({where:{id,active:true},include})
      return row?room(row):missing()
    })
  }
  search(criteria:Criteria,revision:number,limit:number,cursor:string|null){
    return readOnly(this.db,tx=>this.results(tx,criteria,revision,limit,cursor,null,null))
  }
  /** Searches with the criteria saved in this guest's context, never with criteria sent again.
   * asCards is for the assistant: a combo comes back as one card, when the guest asked for several rooms
   * or when no single room is big enough. */
  searchContext(ownerId:string,id:string,q:ContextSearch,asCards=false){
    return readOnly(this.db,async tx=>{
      const ctx=await tx.searchContext.findFirst({where:{id,ownerId,expiresAt:{gt:new Date()}}})
      if(!ctx)return missing()
      if(ctx.revision!==q.expectedRevision)fail(409,'CONTEXT_STALE')
      const criteria=ctx.criteria
      validate(criteria)
      if(!Object.hasOwn(q,'continuationTurnId'))return this.results(tx,criteria,ctx.revision,q.limit,q.cursor,ownerId,id,asCards)
      if(q.cursor!==null||q.limit!==20)invalid('cursor')
      return this.continued(tx,ownerId,id,uuid(q.continuationTurnId!),criteria,ctx.revision)
    })
  }
  /** Attaches the results to the chat turn whose suggestion the guest just confirmed. */
  private async continued(tx:Tx,ownerId:string,contextId:string,turnId:string,criteria:Criteria,revision:number){
    const turn=await latestContinuation(tx,ownerId,contextId,turnId)
    const answer=turn.validatedResponse as any
    const display=answer.displayV1
    if(!display.resume||display.ackRevision!==revision||display.result)fail(409,'CONTEXT_STALE')
    const page=await this.results(tx,criteria,revision,20,null,ownerId,contextId)
    const {resultSetId,expiresAt,items,combos}=page
    const result={resultSetId,expiresAt:expiresAt.toISOString(),items:items.slice(0,3),...(combos?{combos:combos.slice(0,3)}:{})}
    const update=await tx.conversationTurn.updateMany({where:{id:turn.id,ownerId,contextId,
      validatedResponse:{equals:answer},expiresAt:{gt:new Date()}},
      data:{validatedResponse:{...answer,displayV1:{...display,result:JSON.parse(JSON.stringify(result))}}}})
    if(update.count!==1)fail(409,'CONTEXT_STALE')
    return page
  }
  private async results(tx:Tx,criteria:Criteria,contextRevision:number,limit:number,cursor:string|null,ownerId:string|null,contextId:string|null,asCards=false){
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
      // A single room does not answer a search for several rooms.
      let items:ComboCard[]=(criteria.rooms??1)>1?[]:await rank(tx,criteria,ownerId)
      if(asCards&&!items.length)items=await comboCards(tx,criteria,ownerId)
      snapshot={id:randomUUID(),items,expiresAt:new Date(Date.now()+300000)}
      await tx.resultSet.create({data:{id:snapshot.id,expiresAt:snapshot.expiresAt,ownerId,contextId,contextRevision,
        criteria,fingerprint:hash({key,items}),roomIds:items.map(x=>x.room.id)}})
    }
    const end=offset+limit,nextCursor=end<snapshot.items.length?randomUUID():null
    if(nextCursor)this.pages.set(nextCursor,{key,snapshot,offset:end})
    // Several smaller rooms for a group. The first page carries them once.
    const groups=cursor||asCards?[]:await combos(tx,criteria,ownerId)
    return {resultSetId:snapshot.id,criteria,contextRevision,items:snapshot.items.slice(offset,end),...(groups.length?{combos:groups}:{}),nextCursor,expiresAt:snapshot.expiresAt}
  }
}
