import type {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import type {Tx} from '../../../core/transaction.js'
import type {ChatTrip} from './trip-chat.js'
import {privateText} from '../intent/intent.js'
import type {Card} from './room-fit.js'

export type Asked={id:string,ownerId:string,contextId:string,revision:number,text:string,criteria:any}
export type ChatDeps={db:PrismaClient,search:()=>Promise<{items:Card[],resultSetId:string}>,phase:(stage:string,publish?:(tx:Tx)=>Promise<void>)=>Promise<unknown>}
export const vnd=(n:number)=>n.toLocaleString('vi-VN')+' ₫'
export const emptyAnswer=(t:Asked):any=>({turnId:t.id,contextRevision:t.revision,status:'ANSWER',summary:'',evidenceRefs:[],roomCards:[],resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]})
/** Adds the proof and the buttons of each room card. */
export function offerCards(out:any,cards:Card[]){
  for(const card of cards){
    if([card.hotelName,card.room.name,card.room.policy.summary].some(privateText))throw Error('UNSAFE_DATA')
    const key=randomUUID()
    out.evidenceRefs.push(key)
    out.evidence.push({id:key,kind:'CATALOG',resourceId:card.room.id,version:card.room.version,excerpt:vnd(card.price.totalVnd)+' · Toàn kỳ',observedAt:new Date().toISOString()})
    out.actions.push({type:'OPEN_ROOM',resourceId:card.room.id,label:'Chi tiết'},{type:'REVIEW_QUOTE',resourceId:card.room.id,label:'Đặt phòng'})
  }
}
/** Stops the answer when a room or its search changed since it was read. */
export async function keepCards(tx:Tx,{id,ownerId,contextId,revision}:Asked,out:any){
  const set=await tx.resultSet.findFirst({where:{id:out.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
  if(!set||out.roomCards.some((x:Card)=>!(set.roomIds as string[]).includes(x.room.id)))throw Error('RESULT_SET_EXPIRED')
  for(const {version,...e} of out.evidence){
    if(!await tx.roomType.count({where:{id:e.resourceId,active:true,version}}))throw Error('STALE_ROOM')
    await tx.evidence.create({data:{...e,turnId:id,resourceVersion:version}})
  }
}
/** Closes the turn with this answer, unless it was stopped or timed out. */
export async function closeTurn(tx:Tx,id:string,out:any,promptVersion:string){
  const {count}=await tx.conversationTurn.updateMany({where:{id,state:'PROCESSING',leaseUntil:{gt:new Date()}},data:{validatedResponse:JSON.parse(JSON.stringify(out)),promptVersion,state:'COMPLETED',stage:'DONE'}})
  if(!count)throw Error('expired')
}
type Shown={roomCards?:Card[],trip?:ChatTrip,sponsored?:{card:Card}[]}|null|undefined
/** The rooms of an answer in the order the guest saw them: paid hotels stand first. In a trip they stand apart from the plan. */
export function shownCards(answer:Shown):Card[]{
  const rooms=answer?.roomCards??[]
  if(answer?.trip||!Array.isArray(answer?.sponsored))return rooms
  const paid=answer.sponsored.map(x=>x.card)
  return [...paid,...rooms.filter(x=>!paid.some(p=>p.room.hotelId===x.room.hotelId))]
}
/** Changes the needs without asking and lets the app send the same message again. The change is saved with the answer. */
export function moveNeeds(out:any,{id,ownerId,contextId,revision}:Asked,criteria:any,summary:string){
  const proposalId=randomUUID()
  out.summary=summary
  out.proposedPatch={proposalId,baseRevision:revision,criteria,source:'CHAT',requiresConfirmation:false}
  out.actions.push({type:'ASK_ASSISTANT',resourceId:id,label:'Tìm phòng'})
  return async(tx:Tx)=>{await tx.contextProposal.create({data:{id:proposalId,contextId,ownerId,baseRevision:revision,criteria,source:'CHAT',expiresAt:new Date(Date.now()+300000)}})}
}
/** Earlier answers with rooms, newest first, each with the needs it was searched with. */
export async function shownBefore(db:PrismaClient,{ownerId,contextId}:Asked){
  const rows=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:30,select:{validatedResponse:true}})
  const answers=rows.flatMap(r=>{const a=r.validatedResponse as Shown&{resultSetId?:string}|null,cards:Card[]=[...shownCards(a),...a?.trip?.alternatives?.map(x=>x.card)??[]];return cards.length?[{cards,set:a?.resultSetId}]:[]})
  const sets=await db.resultSet.findMany({where:{ownerId,id:{in:answers.flatMap(a=>a.set??[])}},select:{id:true,criteria:true}})
  return answers.map(a=>({cards:a.cards,criteria:sets.find(s=>s.id===a.set)?.criteria as any}))
}
/** Rooms of the newest answer, in the order the guest saw them. */
export async function lastRooms(db:PrismaClient,{ownerId,contextId}:Asked){
  const rows=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:4,select:{validatedResponse:true}})
  const answer=rows.map(r=>r.validatedResponse as Shown).find(r=>shownCards(r).length)
  return [...shownCards(answer),...answer?.trip?.alternatives?.map(a=>a.card)??[]].map(x=>x.room.id)
}
