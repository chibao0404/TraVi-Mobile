import type {PrismaClient} from '@prisma/client'
import {isDeepStrictEqual} from 'node:util'
import {rank} from '../../catalog/ranking.js'
import {ComposerUnavailable} from '../action/action-wire.js'
import {candidateFacts,compose} from '../intent/intent.js'
import {projection} from '../model/local-model.js'
import type {FixtureModel} from '../model/model-gateway.js'
import type {Choice} from './choose-tool.js'
import type {Turn} from './turn-state.js'

/** Adds reasons to verified room cards. The model never sees or writes a price. */
export async function explainRooms(db:PrismaClient,model:FixtureModel,turn:Turn,safe:any){
  const {id,ownerId,contextId,revision,criteria:c,actionMode,dispatch,phase}=turn
  const cards=candidateFacts(safe.roomCards)
  const validateFacts=async()=>{
    const current=await phase('VALIDATING')
    if(!current||!actionMode)return current
    const active=await db.resultSet.findFirst({where:{id:safe.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
    if(!active||!Array.isArray(active.roomIds))return
    const fresh=await rank(db,c,ownerId)
    for(const entry of safe.roomCards){
      const match=fresh.find(item=>item.room.id===entry.room.id)
      if(!active.roomIds.includes(entry.room.id)||!match||entry.price.pricedAt!==entry.availabilityCheckedAt||
        match.room.version!==entry.room.version||!isDeepStrictEqual(match.room.attributes,entry.room.attributes)||!isDeepStrictEqual(match.price.nights,entry.price.nights)||
        match.price.totalVnd!==entry.price.totalVnd)return
    }
    return current
  }
  let answer:unknown
  try{
    answer=await model.call('final',id,ownerId,revision,{version:'compose-context-v3',cards},validateFacts,dispatch)
  }catch(error){
    if(!actionMode||!(error instanceof ComposerUnavailable))throw error
  }
  try{
    const reasons=compose(answer,cards)
    if(reasons)safe.summary+=' '+reasons
  }catch(error){
    if(!actionMode)throw error
    // The catalog summary is server-generated. All publication guards below still apply.
    safe.warnings.push('Đang hiển thị dữ liệu phòng đã xác minh.')
  }
}
/** Words the final summary from verified facts. Returns false when the turn went stale. */
export async function wordAnswer(db:PrismaClient,model:FixtureModel,{id,ownerId,revision,criteria:c,phase}:Turn,safe:any,intent:Choice['intent']){
  try{
    const answer=await model.call('final',id,ownerId,revision,{facts:projection(safe,intent.change)},()=>phase('VALIDATING'))
    safe.summary=answer.summary
    safe.evidenceRefs=answer.evidenceRefs
  }catch(error){
    // Only a known Composer outage can preserve a verified, read-only catalog response.
    // Never recover forged output, failed permissions, quota, stale data or a proposed edit.
    const outage=error instanceof ComposerUnavailable||error instanceof Error&&error.message==='FIXTURE_FAILURE'
    if(!outage||intent.tool!=='search_rooms'||!safe.roomCards.length||safe.proposedPatch||safe.status!=='ANSWER')throw error
    if(!await phase('VALIDATING'))return false
    const fresh=await rank(db,c,ownerId)
    // Signed URL expiry is generated on each read. Compare image identity and version instead.
    const stable=(room:typeof fresh[number]['room'])=>({...room,images:room.images.map(({urlExpiresAt,...image})=>image)})
    for(const card of safe.roomCards){
      const match=fresh.find(item=>item.room.id===card.room.id)
      if(!match||!isDeepStrictEqual(stable(card.room),stable(match.room))||!isDeepStrictEqual(card.price.nights,match.price.nights)||
        card.price.totalVnd!==match.price.totalVnd||card.hotelName!==match.hotelName)throw Error('STALE_ROOM')
    }
    safe.warnings.push('Đang hiển thị dữ liệu phòng đã xác minh.')
  }
  return true
}
