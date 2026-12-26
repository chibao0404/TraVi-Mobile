import type {PrismaClient} from '@prisma/client'
import type {SearchSlots} from '../intent/search-intent.js'
import type {Turn} from './turn-state.js'

/** The message this one replies to, if it is the latest one, finished, recent and about the same criteria. */
export async function followUp(db:PrismaClient,{id,ownerId,contextId,revision,independent,request}:Turn){
  const previous=independent&&request.parentTurnId
    ?await db.conversationTurn.findFirst({where:{ownerId,contextId,id:{not:id},expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}]})
    :null
  const prior=previous?.validatedResponse as any
  const linked=previous?.state==='COMPLETED'&&previous.id===request.parentTurnId&&
    Date.now()-previous.createdAt.getTime()<300000&&(prior?.displayV1?.ackRevision??previous.contextRevision)===revision
  const parent=linked&&!prior.displayV1?.ackRevision&&Date.parse(prior.displayV1?.slots?.until)>Date.now()?prior.displayV1?.slots:undefined
  return {linked:!!linked,prior,parent:parent as SearchSlots|undefined}
}
export type FollowUp=Awaited<ReturnType<typeof followUp>>
