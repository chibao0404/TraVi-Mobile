import {publishAds} from '../../ads/ads.service.js'
import {processing} from '../turn.store.js'
import type {Ads} from './read-rooms.js'
import type {Review} from './review-plan.js'
import type {Plan} from './rule-plan.js'
import type {Turn} from './turn-state.js'

/** Last check and publication in one transaction. Any fact that changed since it was read stops the answer. */
export async function publishAnswer(turn:Turn,safe:any,{originTurn,referencedSet}:Plan,flow:Review['flow'],ads:Ads){
  const {id,ownerId,contextId,revision,request,scope,semantic,actionMode,phase}=turn
  await phase('DONE',async tx=>{
    for(const source of new Set(actionMode?[request.parentTurnId,originTurn].filter(Boolean):[])){
      const origin=await tx.conversationTurn.findFirst({where:{id:source,ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()},createdAt:{gt:new Date(Date.now()-300000)}}})
      if(!origin)throw Error('STALE_PARENT')
    }
    if(safe.evidence.some((e:any)=>e.kind==='BOOKING'&&e.resourceId!==scope.bookingId))throw Error('STALE_BOOKING')
    for(const e of safe.evidence){
      if(e.kind==='BOOKING'&&!await tx.booking.count({where:{id:e.resourceId,ownerId,version:e.version}}))throw Error('STALE_BOOKING')
      if(['PRICE_PREVIEW','CATALOG','POLICY'].includes(e.kind)&&!await tx.roomType.count({where:{id:e.resourceId,active:true,...(e.kind==='POLICY'?{policyVersion:e.version}:{version:e.version})}}))throw Error('STALE_ROOM')
    }
    if(actionMode&&request.resultSetId&&referencedSet!==request.resultSetId&&safe.roomCards.length){
      const browse=await tx.resultSet.findFirst({where:{id:request.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
      const ids=browse?.roomIds
      if(!Array.isArray(ids)||safe.roomCards.some((card:any)=>!ids.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
    }
    if(referencedSet&&safe.roomCards.length){
      const origin=await tx.resultSet.findFirst({where:{id:referencedSet,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
      const members=origin?.roomIds
      if(!Array.isArray(members)||safe.roomCards.some((card:any)=>!members.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
    }
    if(safe.resultSetId){
      const current=await tx.resultSet.findFirst({where:{id:safe.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
      const ordered=current?.roomIds
      if(!Array.isArray(ordered)||safe.roomCards.some((card:any)=>!ordered.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
    }
    if(ads.length&&safe.roomCards.length)safe.sponsored=await publishAds(tx,ads)
    const patch=safe.proposedPatch
    if(patch)await tx.contextProposal.create({data:{id:patch.proposalId,contextId,ownerId,baseRevision:revision,criteria:patch.criteria,
      source:'CHAT',expiresAt:new Date(Date.now()+300000)}})
    for(const e of safe.evidence){
      const {version,...rest}=e
      await tx.evidence.create({data:{...rest,turnId:id,resourceVersion:version}})
    }
    const result=await tx.conversationTurn.updateMany({where:{id,...processing,leaseUntil:{gt:new Date()}},
      data:{...(!semantic&&flow?.kind==='search'?{promptVersion:'lodging-v2'}:{}),validatedResponse:safe,state:'COMPLETED',stage:'DONE'}})
    if(!result.count)throw Error('expired')
  })
}
