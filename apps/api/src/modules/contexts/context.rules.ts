import type {Prisma} from '@prisma/client'
import {isDeepStrictEqual} from 'node:util'
import {matches,schemas,uuid} from '../../core/contract.js'
import {fail,invalid,missing} from '../../core/http.js'

export const view={expiresAt:true,id:true,revision:true,criteria:true,scope:true,updatedAt:true}
export const visible=(ownerId:string,id:string)=>{
  if(!uuid.test(id))invalid()
  return {id,ownerId,expiresAt:{gt:new Date()}}
}
export async function validate(tx:Prisma.TransactionClient,ownerId:string,b:any,update:boolean){
  if(!matches(update?schemas.ContextUpdate:schemas.ContextCreate,b))invalid()
  if(update&&!(b.source==='FORM'&&b.proposalId===null||b.source==='CHAT_CONFIRMED'&&b.proposalId!==null))invalid()
  if(update&&Object.hasOwn(b,'continuationTurnId')&&(typeof b.continuationTurnId!=='string'||!uuid.test(b.continuationTurnId)))invalid()
  if(update&&Object.hasOwn(b,'budgetUnit')&&(!b.continuationTurnId||!['NIGHT','TOTAL'].includes(b.budgetUnit)))invalid()
  const c=b.criteria,s=b.scope
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  if(c.checkIn&&c.checkIn<today)invalid()
  const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
  if(c.checkIn&&c.checkOut&&(nights<1||nights>366))invalid()
  if(c.preferences.some((p:any)=>!p.value&&c.mandatory.includes(p.attribute)))invalid()
  if(new Set(c.mandatory).size!==c.mandatory.length ||
    new Set(c.preferences.map((p:any)=>p.attribute)).size!==c.preferences.length ||
    c.preferences.some((p:any)=>p.source!=='FORM'||p.analysisId!==null))invalid()
  if(c.locationId&&!await tx.location.count({where:{id:c.locationId}}))missing()
  if(s.stayId&&!await tx.stay.count({where:{id:s.stayId,ownerId,deletedAt:null}}))missing()
  if(s.bookingId){
    const booking=await tx.booking.findFirst({where:{id:s.bookingId,ownerId,criteriaSnapshot:{equals:c}}})
    if(!booking||s.stayId&&booking.stayId!==s.stayId||s.roomId&&booking.roomId!==s.roomId)missing()
  }
  if(s.roomId&&!await tx.roomType.count({where:{id:s.roomId}}))missing()
  if(!!s.imageId!==!!s.imageVersion||s.imageId&&!s.roomId)invalid()
  if(s.imageId&&!await tx.roomImage.count({where:{id:s.imageId,roomId:s.roomId,version:s.imageVersion,active:true}}))missing()
  return {criteria:c,scope:s}
}

export async function latestContinuation(tx:Prisma.TransactionClient,ownerId:string,contextId:string,id:string){
  const turn=await tx.conversationTurn.findFirst({where:{ownerId,contextId,expiresAt:{gt:new Date()}},
    orderBy:[{createdAt:'desc'},{id:'desc'}]})
  if(!turn||turn.id!==id||turn.state!=='COMPLETED'||!turn.userText||
    Date.now()-turn.createdAt.getTime()>=300000||Date.parse((turn.validatedResponse as any)?.displayV1?.slots?.until)<=Date.now()||!(turn.validatedResponse as any)?.displayV1)
    return fail(409,'CONTEXT_STALE')
  return turn
}

/** The form may only fill in what the assistant asked for. Everything else must stay as it was. */
export function checkFormAnswer(display:any,criteria:any,budgetUnit?:'NIGHT'|'TOTAL'){
  const {checkIn,checkOut,budgetTotalVnd,guests,...preserve}=criteria
  const {slots,criteria:old}=display
  if(budgetUnit&&!slots?.amount)invalid()
  if(slots){
    const expected=old.preferences.slice()
    for(const attribute of slots.preferences??[]){
      if(!expected.some((p:any)=>p.attribute===attribute))expected.push({attribute,value:true,source:'FORM',analysisId:null})
    }
    if(!isDeepStrictEqual(expected,preserve.preferences))invalid()
    preserve.preferences=old.preferences
    if(!checkIn||!checkOut||guests!==(slots.guests??old.guests))invalid()
    if(!slots.needsDates&&(checkIn!==(slots.arrival??old.checkIn)||checkOut!==(slots.departure??old.checkOut)))invalid()
    if(slots.amount){
      const unit=slots.unit??budgetUnit
      if(!unit||budgetUnit&&unit!==budgetUnit)invalid()
      const nights=(Date.parse(checkOut)-Date.parse(checkIn))/86400000
      if(budgetTotalVnd!==slots.amount*(unit==='NIGHT'?nights:1))invalid()
    }else if(budgetTotalVnd!==old.budgetTotalVnd)invalid()
  }
  if(!isDeepStrictEqual({...preserve,checkIn:old.checkIn,checkOut:old.checkOut,budgetTotalVnd:old.budgetTotalVnd,guests:old.guests},old))invalid()
  if(display.guests&&guests!==display.guests)invalid()
}
