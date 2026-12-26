import type {PrismaClient} from '@prisma/client'

/** The app sends the same words again once a change is applied. Reading them twice must not move the dates again. */
export async function alreadyApplied(db:PrismaClient,{ownerId,contextId,revision,text}:{ownerId:string,contextId:string,revision:number,text:string}){
  const last=await db.conversationTurn.findFirst({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},
    orderBy:[{createdAt:'desc'},{id:'desc'}],select:{userText:true,validatedResponse:true}})
  const patch=(last?.validatedResponse as {proposedPatch?:{baseRevision:number}|null}|null)?.proposedPatch
  return !!patch&&last!.userText===text&&patch.baseRevision===revision-1
}
