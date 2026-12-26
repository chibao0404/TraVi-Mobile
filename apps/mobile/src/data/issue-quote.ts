import {session} from '../core/session/native'
import type {Quote} from '../domain/booking'
import type {RoomPick} from '../domain/catalog'
import type {Stay} from '../domain/stay'
import {Journal,requestId} from './booking-journal'
import type {OpenFlow} from './bookings.api'

export async function issueQuote(roomId:string,open:OpenFlow,old?:Quote,rooms?:RoomPick[]){
  const ctx=session.context
  if(!ctx||!roomId)throw Error('CONTEXT_STALE')
  const journal=new Journal(session)
  const origin=session.origin
  const stayId=origin&&!origin.update?origin.id:null
  try{
    if(await journal.read())return open('result')
    if(ctx.scope.stayId!==stayId)throw Error('CONTEXT_STALE')
    const expectedStayRevision=stayId?origin!.revision:null
    if(stayId){
      const latest=await session.request<Stay>('stays/'+stayId)
      if(latest.id!==stayId||latest.revision!==expectedStayRevision)throw Error('VERSION_STALE')
    }
    if(ctx!==session.context||origin!==session.origin)throw Error('CONTEXT_STALE')
    if(old&&old.stayRevision!==expectedStayRevision)throw Error('VERSION_STALE')
    const q=await journal.send({operation:'CREATE_QUOTE',key:requestId(),body:{
      roomId,contextId:ctx.id,contextRevision:ctx.revision,stayId,expectedStayRevision,...(rooms?{rooms}:{})}})
    open('quote',q.id,old?.id)
  }catch(e){
    if(await journal.read())return open('result')
    throw e
  }
}
