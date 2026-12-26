import type {PrismaClient} from '@prisma/client'
import {normalize} from '../intent/language.js'
import {checkRead} from '../model/local-model.js'
import type {FixtureModel} from '../model/model-gateway.js'
import type {Review} from './review-plan.js'
import type {Plan} from './rule-plan.js'
import type {Turn} from './turn-state.js'

/** Offers only the reads this guest may do now. The model can pick one of them or none. */
export async function chooseTool(db:PrismaClient,model:FixtureModel,turn:Turn,{policy,...review}:Review,selection:Plan['selection']){
  const {id,ownerId,contextId,revision,request,criteria:c,scope,semantic,phase}=turn
  let selected=review.selected
  const offers:{name:string,args:Record<string,string>}[]=[]
  const roomTool=['get_room_details','prepare_booking_draft','get_quote'].includes(policy.tool??'')
  if(!semantic&&policy.tool==='get_my_booking'){
    if(scope.bookingId)offers.push({name:policy.tool,args:{bookingId:scope.bookingId}})
  }else if(!semantic&&roomTool&&!scope.bookingId){
    if(!await phase('RETRIEVING'))return null
    const candidates=await db.roomType.findMany({where:{active:true,hotel:{locationId:c.locationId}},select:{id:true,name:true},orderBy:{id:'asc'},take:100})
    const named=candidates.filter(x=>selection.names.includes(normalize(x.name)))
    const match=named.length===1?named[0]:!named.length&&selection.here?candidates.find(x=>x.id===scope.roomId):null
    if(match)offers.push({name:policy.tool!,args:{roomId:match.id}})
  }else if(!semantic&&policy.tool&&(policy.tool==='get_weather'||!scope.bookingId)){
    offers.push({name:policy.tool,args:{}})
    if(policy.tool==='search_rooms'&&selection.weather)offers.push({name:'get_weather',args:{}})
    if(policy.tool==='get_weather'&&selection.search&&!scope.bookingId)offers.push({name:'search_rooms',args:{}})
  }
  const intent={...policy}
  const invoke=!semantic&&!!(policy.tool||policy.change)
  if(invoke){
    const rows=await db.conversationTurn.findMany({where:{contextId,ownerId,contextRevision:revision,state:'COMPLETED',expiresAt:{gt:new Date()}},
      orderBy:{createdAt:'desc'},take:4,select:{validatedResponse:true}})
    const recent=rows.map(({validatedResponse:r}:any)=>({status:r?.status,summary:r?.summary?.slice(0,100),refs:r?.evidenceRefs?.slice(0,2)}))
    const binding=request.resultSetId?await db.resultSet.findFirst({where:{id:request.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}}):null
    const input={criteria:c,orderedRoomIds:Array.isArray(binding?.roomIds)?binding.roomIds.filter((v):v is string=>typeof v==="string").slice(0,20):[],text:request.text.replace(/\S+@\S+|\b\d{9,}\b/g,'[ẩn]'),recent,offers}
    const output=await model.call('planner',id,ownerId,revision,input,()=>phase('PLANNING'))
    const read=checkRead(output,input,policy)
    intent.tool=read?.name as typeof policy.tool
    selected=read?.args.roomId
    intent.change=output.change??undefined
    if(policy.tool&&!read){
      intent.status='NEEDS_INPUT'
      intent.summary=scope.bookingId?'Hãy chọn nhu cầu đang tìm để tìm phòng khác.':policy.tool==='get_my_booking'?'Bạn chọn đặt phòng cần xem trong phần đổi ngữ cảnh nhé.':'Bạn muốn xem phòng nào? Hãy cho mình tên phòng.'
    }
  }
  return {intent,selected,invoke}
}
export type Choice=NonNullable<Awaited<ReturnType<typeof chooseTool>>>
