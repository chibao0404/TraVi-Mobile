import {createHash} from 'node:crypto'
import type {Tx} from '../../core/transaction.js'

export type Session={user:{id:string,kind:string},authExpiry:number}
export type TurnRequest={turnId:string,contextId:string,contextRevision:number,text:string,inputSource:'TEXT',
  resultSetId:string|null,analysisId:null,parentTurnId?:string}
export const day=86400000
export const fields={id:true,contextId:true,contextRevision:true,stage:true,state:true,userText:true,validatedResponse:true,errorCode:true,createdAt:true}
export function dto({validatedResponse,...row}:any,appliedRevision?:number|null){
 const patch=validatedResponse?.proposedPatch
 if(patch){
   patch.expiresAt=new Date(+row.createdAt+300000).toISOString()
   if(appliedRevision!=null)patch.appliedRevision=appliedRevision
   if(Date.parse(patch.expiresAt)<=Date.now()&&appliedRevision==null)validatedResponse.proposedPatch=null
 }
 // The tap and booking marks are for counting only.
 if(validatedResponse?.sponsored)validatedResponse.sponsored=[validatedResponse.sponsored].flat().map(({clickedAt:_c,bookedAt:_b,...ad}:any)=>ad)
 if(validatedResponse?.finder)delete validatedResponse.finder
 if(validatedResponse?.held)delete validatedResponse.held
 if(validatedResponse?.about)delete validatedResponse.about
 const displayV1=validatedResponse?.displayV1
 if(!displayV1)return {...row,response:validatedResponse}
 const {displayV1:_,...response}=validatedResponse
 return {...row,response,displayV1}
}
export const processing={state:'PROCESSING'}
export const hash=(body:any)=>createHash('sha256').update(JSON.stringify(body,Object.keys(body).sort())).digest('hex')
export async function permitted(tx:Tx,ctx:any,req:Session){
  const ownerId=req.user.id,scope=ctx.scope
  if(scope.bookingId||scope.stayId){
    if(req.user.kind!=='REGISTERED')return false
    if(scope.bookingId&&!await tx.booking.count({where:{id:scope.bookingId,ownerId,criteriaSnapshot:{equals:ctx.criteria},...(scope.stayId?{stayId:scope.stayId}:{})}}))return false
    if(scope.stayId&&!await tx.stay.count({where:{id:scope.stayId,ownerId,deletedAt:null}}))return false
  }
  return req.authExpiry>Date.now()&&+ctx.expiresAt>Date.now()
}
export async function expire(tx:Tx){
  const now=new Date()
  await tx.usageLedger.updateMany({where:{state:'RESERVED',createdAt:{lte:new Date(Date.now()-35000)}},data:{state:'UNKNOWN'}})
  const dead=await tx.conversationTurn.updateManyAndReturn({where:{...processing,leaseUntil:{lte:now}},
    data:{state:'FAILED',stage:'DONE',errorCode:'TIMEOUT'},select:{id:true}})
  if(dead.length)await tx.usageLedger.updateMany({where:{workflowId:{in:dead.map(x=>x.id)},state:'RESERVED'},data:{state:'UNKNOWN'}})
}
