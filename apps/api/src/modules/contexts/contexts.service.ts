import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {fail,invalid,missing} from '../../core/http.js'
import type {Tx} from '../../core/transaction.js'
import {checkFormAnswer,latestContinuation,validate,view,visible} from './context.rules.js'

type Fields=Awaited<ReturnType<typeof validate>>
type Current={revision:number,same:boolean}
@Injectable()
export class ContextsService{
  constructor(private readonly db:PrismaClient){}
  create(ownerId:string,body:unknown){
    return this.db.$transaction(async tx=>{
      const fields=await validate(tx,ownerId,body,false)
      return tx.searchContext.create({data:{...fields,id:randomUUID(),ownerId,expiresAt:new Date(Date.now()+86400000)},select:view})
    })
  }
  async get(ownerId:string,id:string){
    return await this.db.searchContext.findFirst({where:visible(ownerId,id),select:view})??missing()
  }
  /** Saves new criteria under the revision the guest saw. An unchanged context keeps its revision. */
  async update(ownerId:string,id:string,body:any){
    const where=visible(ownerId,id)
    return this.db.$transaction(async tx=>{
      const fields=await validate(tx,ownerId,body,true)
      const [current]=await tx.$queryRaw<Current[]>`SELECT revision,
        criteria=${JSON.stringify(fields.criteria)}::jsonb AND scope=${JSON.stringify(fields.scope)}::jsonb AS same
        FROM search_context WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid AND expires_at>now() FOR UPDATE`
      if(!current)return missing()
      if(!await tx.searchContext.count({where:visible(ownerId,id)}))missing()
      if(current.revision!==body.expectedRevision)fail(409,'CONTEXT_STALE')
      if(body.source==='CHAT_CONFIRMED')await this.acceptProposal(tx,ownerId,id,body.proposalId,fields,current)
      if(body.continuationTurnId)await this.confirmTurn(tx,ownerId,id,body,fields,current)
      if(current.same)return tx.searchContext.findUniqueOrThrow({where:{id},select:view})
      const [row]=await tx.searchContext.updateManyAndReturn({where:{...where,revision:body.expectedRevision},
        data:{...fields,revision:{increment:1},updatedAt:new Date()},select:view})
      if(row)return row
      if(!await tx.searchContext.count({where}))missing()
      return fail(409,'CONTEXT_STALE')
    })
  }
  /** The guest accepted a change the assistant proposed. It must match the stored proposal exactly. */
  private async acceptProposal(tx:Tx,ownerId:string,contextId:string,proposalId:string,fields:Fields,current:Current){
    if(fields.scope.bookingId)invalid()
    if(!await tx.searchContext.count({where:{...visible(ownerId,contextId),scope:{equals:fields.scope}}}))fail(409,'CONTEXT_STALE')
    const applied=await tx.contextProposal.updateMany({where:{id:proposalId,ownerId,contextId,
      source:'CHAT',baseRevision:current.revision,appliedRevision:null,expiresAt:{gt:new Date()},
      criteria:{equals:fields.criteria}},data:{appliedRevision:current.revision+(current.same?0:1)}})
    if(!applied.count)fail(409,'CONTEXT_STALE')
  }
  /** Marks the chat turn behind this change as confirmed, so the search can continue in the conversation. */
  private async confirmTurn(tx:Tx,ownerId:string,contextId:string,body:any,fields:Fields,current:Current){
    const context=await tx.searchContext.findFirst({where:visible(ownerId,contextId)})
    if(!context||fields.scope.bookingId||fields.scope.stayId||!isDeepStrictEqual(context.scope,fields.scope))return invalid()
    const turn=await latestContinuation(tx,ownerId,contextId,body.continuationTurnId)
    const answer=turn.validatedResponse as any
    const display=answer.displayV1
    if((turn.promptVersion==='action_v1'&&!display.resume)||turn.contextRevision!==current.revision||display.ackRevision||!isDeepStrictEqual(context.criteria,display.criteria))
      fail(409,'CONTEXT_STALE')
    if(body.source==='CHAT_CONFIRMED'){
      if(answer.proposedPatch?.proposalId!==body.proposalId)invalid()
    }else{
      if(answer.status!=='NEEDS_INPUT'||answer.proposedPatch)invalid()
      checkFormAnswer(display,fields.criteria,body.budgetUnit)
    }
    const receipt={...display,...(display.slots?.amount&&body.budgetUnit?{slots:{...display.slots,unit:body.budgetUnit}}:{}),
      confirmedAt:new Date().toISOString(),ackRevision:current.revision+Number(!current.same),criteria:fields.criteria}
    const updated=await tx.conversationTurn.updateMany({where:{id:turn.id,ownerId,contextId,
      validatedResponse:{equals:answer},expiresAt:{gt:new Date()}},data:{validatedResponse:{...answer,displayV1:receipt}}})
    if(updated.count!==1)fail(409,'CONTEXT_STALE')
  }
}
