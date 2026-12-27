import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {envelope,fail} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {clock,mutate,transaction} from '../../core/transaction.js'
import {answerRequest,hotelRequests} from '../bookings/booking-requests.js'
import {parts,type SaleInput,submitSale,view,withdrawSale} from './partner-sale.js'

@Injectable()
export class PartnerService{
  constructor(private readonly db:PrismaClient){}
  /** Hotels this account runs. Anyone else is refused. */
  async hotels({user}:SignedIn){
    const rows=user.kind==='REGISTERED'?await this.db.hotelPartner.findMany({where:{userId:user.id},select:{hotelId:true}}):[]
    return rows.length?rows.map(r=>r.hotelId):fail(403,'FORBIDDEN')
  }
  async rooms(hotelIds:string[]){
    const rows=await this.db.roomType.findMany({where:{hotelId:{in:hotelIds},active:true},select:{id:true,name:true,capacity:true,hotel:{select:{id:true,name:true}}},orderBy:[{hotelId:'asc'},{id:'asc'}],take:100})
    return {items:rows.map(({hotel,...r})=>({...r,hotelId:hotel.id,hotelName:hotel.name}))}
  }
  async sales(hotelIds:string[]){
    const now=await clock(this.db)
    const rows=await this.db.flashSale.findMany({where:{roomType:{hotelId:{in:hotelIds}}},include:parts,orderBy:[{startsAt:'desc'},{id:'asc'}],take:100})
    return {items:rows.map(r=>view(r,now))}
  }
  requests(hotelIds:string[]){return hotelRequests(this.db,hotelIds)}
  answer(userId:string,hotelIds:string[],id:string,input:{accepted:boolean,reply:string}){
    return transaction(this.db,tx=>answerRequest(tx,userId,hotelIds,id,input))
  }
  submit(ownerId:string,key:string,input:SaleInput){
    return mutate(this.db,ownerId,'CREATE_FLASH_SALE',key,input,async tx=>envelope(await submitSale(tx,ownerId,input)))
  }
  withdraw(ownerId:string,key:string,id:string){
    return mutate(this.db,ownerId,'WITHDRAW_FLASH_SALE',key,{id},async tx=>envelope(await withdrawSale(tx,ownerId,id)))
  }
}
