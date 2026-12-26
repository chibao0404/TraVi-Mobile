import {Injectable} from '@nestjs/common'
import {type Prisma,PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {envelope,fail,invalid,missing} from '../../core/http.js'
import type {Tx} from '../../core/transaction.js'
import {include,invalidateWatch,locked,snapshot,write,type Write} from './stay-record.js'

@Injectable()
export class StaysService{
  constructor(private readonly db:PrismaClient){}
  private keyed(ownerId:string,operation:string,key:string,input:unknown,run:(tx:Tx)=>Promise<ReturnType<typeof envelope>>){
    if(!/^[A-Za-z0-9_-]{16,100}$/.test(key))fail(400,'INVALID_INPUT')
    const requestHash=createHash('sha256').update(JSON.stringify(input,Object.keys(input as object).sort())).digest('hex')
    return this.db.$transaction(async tx=>{
      const scope={ownerId,operation,key}
      await tx.requestKey.createMany({data:[{...scope,requestHash,state:'PROCESSING'}],skipDuplicates:true})
      const where={ownerId_operation_key:scope}
      const record=await tx.requestKey.findUniqueOrThrow({where})
      if(record.requestHash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT')
      if(record.responseJson){
        if(operation==='createStay'&&record.resourceId&&!await tx.stay.count({where:{ownerId,id:record.resourceId,deletedAt:null}}))fail(404,'NOT_FOUND')
        return record.responseJson
      }
      const result=await run(tx)
      await tx.requestKey.update({where,data:{state:'SUCCEEDED',resourceId:(result.data as {id?:string}).id,responseJson:result as Prisma.InputJsonValue}})
      return result
    })
  }
  async list(ownerId:string,limit:number,cursor?:string){
    const where={ownerId,deletedAt:null}
    if(cursor&&!await this.db.stay.count({where:{...where,id:cursor}}))invalid()
    const rows=await this.db.stay.findMany({where,include,orderBy:[{updatedAt:'desc'},{id:'asc'}],
      ...(cursor?{cursor:{id:cursor},skip:1}:{}),take:limit+1})
    return {items:rows.slice(0,limit).map(snapshot),nextCursor:rows.length>limit?rows[limit-1].id:null}
  }
  async get(ownerId:string,id:string){
    const row=await this.db.stay.findFirst({where:{ownerId,id,deletedAt:null},include})
    return row?snapshot(row):missing()
  }
  create(ownerId:string,key:string,b:Write){return this.keyed(ownerId,'createStay',key,b,tx=>write(tx,ownerId,b))}
  update(ownerId:string,id:string,b:Write){return this.db.$transaction(tx=>write(tx,ownerId,b,id))}
  remove(ownerId:string,key:string,id:string,b:{expectedRevision:number}){
    return this.keyed(ownerId,'deleteStay',key,{id,...b},async tx=>{
      const row=await locked(tx,ownerId,id,b.expectedRevision)
      if(row.linkedBookingId||await tx.booking.count({where:{stayId:id}}))fail(409,'STAY_HAS_BOOKING')
      await tx.stay.update({where:{id},data:{deletedAt:new Date(),revision:{increment:1},updatedAt:new Date()}})
      await invalidateWatch(tx,row,true)
      return envelope({ok:true})
    })
  }
}
