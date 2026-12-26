import type {PrismaClient,SearchContext} from '@prisma/client'
import type {Tx} from '../../../core/transaction.js'
import type {rank} from '../../catalog/ranking.js'
import {lockAdmission} from '../model/admission.js'
import type {FixtureModel} from '../model/model-gateway.js'
import {permitted,processing,type Session,type TurnRequest} from '../turn.store.js'

export type SearchPage={items:Awaited<ReturnType<typeof rank>>,resultSetId:string}
export type Phase=(stage:string,publish?:(tx:Tx)=>Promise<void>)=>Promise<SearchContext|null>
/** Everything the steps of one message share. Steps read it and never change it. */
export type Turn={
  id:string,ownerId:string,contextId:string,revision:number,request:TurnRequest
  /** Criteria and scope the guest confirmed, as stored in the context. */
  criteria:any,scope:any
  /** True outside a saved stay or a booking. */
  independent:boolean
  /** A server-installed evaluation transport. Normal chats leave it empty. */
  dispatch:FixtureModel['semantic'],semantic:boolean,actionMode:boolean
  phase:Phase
  search:()=>Promise<SearchPage>
}
/**
 * Every step passes here first: the turn must still be open, the context unchanged and the guest still allowed.
 * Returns null when the answer would be about old data. The turn is then closed as STALE.
 */
export function phaseOf(db:PrismaClient,req:Session,request:TurnRequest):Phase{
  const {turnId:id,contextId,contextRevision:revision}=request,ownerId=req.user.id
  return async(stage,publish)=>db.$transaction(async tx=>{
    await lockAdmission(tx)
    const row=await tx.conversationTurn.findFirst({where:{id,ownerId,...processing,leaseUntil:{gt:new Date()}}})
    if(!row)throw Error('closed')
    await tx.$executeRaw`SELECT id FROM search_context WHERE id=${contextId}::uuid FOR UPDATE`
    const ctx=await tx.searchContext.findFirst({where:{id:contextId,revision,ownerId,expiresAt:{gt:new Date()}}})
    if(!ctx||!await permitted(tx,ctx,req)){
      await tx.conversationTurn.update({where:{id},data:{state:'STALE',stage:'DONE',errorCode:'CONTEXT_STALE'}})
      return null
    }
    if(publish)await publish(tx)
    else await tx.conversationTurn.update({where:{id},data:{stage}})
    return ctx
  })
}
