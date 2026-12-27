import type {PrismaClient} from '@prisma/client'
import {sponsor} from '../../ads/ads.service.js'
import {guestTaste} from '../../home/guest-taste.js'
import {aboutHotels,cardFit} from '../chat/highlights.js'
import {tasteFit} from '../chat/room-fit.js'
import {privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import type {Draft} from './draft-answer.js'
import type {Plan} from './rule-plan.js'
import type {Turn} from './turn-state.js'

export type Ads=Awaited<ReturnType<typeof sponsor>>
type Wanted=Pick<Plan,'selection'|'selected'|'pair'|'referencedSet'>&{tool:string}
/** Search, compare, details and price preview. Rooms come only from the guest's own search. Null stops a stale turn. */
export async function readRooms(db:PrismaClient,turn:Turn,{out,evidence,action,clarify}:Draft,{tool,selection,selected,pair,referencedSet}:Wanted):Promise<{ads:Ads}|null>{
  const {ownerId,contextId,revision,request,criteria:c,scope,semantic,independent,phase,search}=turn
  let ads:Ads=[]
  let fitted:Map<string,ReturnType<typeof tasteFit>>|undefined
  const preview=['get_quote','prepare_booking_draft'].includes(tool)
  const sourceId=referencedSet??request.resultSetId
  const set=sourceId?await db.resultSet.findFirst({where:{id:sourceId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}}):null
  const requested=pair??(selected?[selected]:[])
  if(scope.bookingId)clarify('Để tìm phòng khác, hãy đổi sang nhu cầu đang tìm.')
  else if(sourceId&&(!set||!requested.every(id=>Array.isArray(set.roomIds)&&set.roomIds.includes(id))))clarify('Danh sách đã thay đổi. Bạn tìm lại rồi chọn phòng nhé.')
  else{
    if(!await phase('RETRIEVING'))return null
    // Read before searching, so this search cannot shape the profile.
    const taste=!semantic&&independent&&tool==='search_rooms'&&!pair&&!selected&&!selection.compare&&c.sort==='RELEVANCE'?await guestTaste(db,ownerId):null
    const result=await search()
    if(taste){
      // Same criteria, but rooms that suit this guest's own history come first.
      const own=new Map(result.items.map(x=>[x.room.id,tasteFit(x,taste)]))
      result.items.sort((a,b)=>b.matched.length-a.matched.length||own.get(b.room.id)!.score-own.get(a.room.id)!.score)
      fitted=own
    }
    const named=result.items.filter(x=>selection.names.includes(normalize(x.room.name)))
    const bound=result.items.filter(x=>x.room.id===scope.roomId||Array.isArray(set?.roomIds)&&set.roomIds.length===1&&x.room.id===set.roomIds[0])
    const items=pair?pair.flatMap(id=>result.items.filter(x=>x.room.id===id)):
      selected?result.items.filter(x=>x.room.id===selected):
      named.length?named:tool==='search_rooms'?result.items:bound.filter(()=>selection.here)
    if(pair&&items.length!==2)clarify('Một trong hai phòng không còn trong kết quả. Bạn tìm lại rồi chọn hai phòng nhé.')
    else if(selected&&set&&(!Array.isArray(set.roomIds)||!set.roomIds.includes(selected)))clarify('Danh sách đã thay đổi. Hãy tìm lại và chọn phòng theo tên.')
    else if((preview||tool==='get_room_details')&&items.length!==1)clarify('Bạn muốn xem phòng nào? Hãy cho mình tên phòng.')
    else if(!items.length)clarify('Chưa tìm thấy phòng phù hợp. Bạn có muốn điều chỉnh tiêu chí?')
    else{
      out.resultSetId=result.resultSetId
      const {limit}=selection
      out.roomCards=items.slice(0,limit)
      out.summary=preview?'Giá toàn kỳ. Chưa giữ phòng, bạn cần xem và xác nhận báo giá.':'Các phòng phù hợp với nhu cầu hiện tại. Giá toàn kỳ đã gồm thuế, phí.'
      const first=items[0].room
      const desk=(room:typeof first)=>room.attributes.find(a=>a.attribute==='desk'&&a.provenance==='CATALOG_VERIFIED')?.value
      const wifi=first.attributes.find(a=>a.attribute==='wifi'&&a.provenance==='CATALOG_VERIFIED')?.value
      if(!preview&&tool==='get_room_details'){
        const facts:string[]=[]
        if(selection.desk)facts.push(desk(first)==null?'chưa xác nhận bàn làm việc':desk(first)?'có bàn làm việc':'không có bàn làm việc')
        if(selection.wifi)facts.push(wifi==null?'chưa xác nhận Wi-Fi':wifi?'có Wi-Fi':'không có Wi-Fi')
        if(facts.length)out.summary='Theo danh mục, phòng này '+facts.join(' và ')+'.'
        if(selection.policy){
          const rule=first.policy
          if(/https?:|[<>]|ignore|prompt|bo qua/i.test(rule.summary))throw Error('UNSAFE_POLICY')
          out.summary=rule.summary.slice(0,500)
          evidence('POLICY',first.id,rule.version,out.summary)
        }
      }
      if(selection.prefer&&c.sort==='RELEVANCE'){
        out.roomCards=[...items].sort((a,b)=>Number(desk(b.room)===true)-Number(desk(a.room)===true)).slice(0,limit)
        out.summary='Ưu tiên phòng có bàn làm việc đã xác nhận. Các tiêu chí tìm kiếm vẫn giữ nguyên.'
      }
      if(!preview&&(selection.compare||named.length===2)&&items.length>1){
        const preferred=items.slice(0,2).find(x=>desk(x.room))
        if(items.slice(0,2).some(x=>/https?:|[<>]|ignore|prompt|bo qua/i.test(normalize(x.room.policy.summary))))throw Error('UNSAFE_POLICY')
        for(const x of items.slice(0,2))evidence('POLICY',x.room.id,x.room.policy.version,x.room.policy.summary.slice(0,300))
        out.roomCards=items.slice(0,2)
        out.summary=preferred?'Nếu cần bàn làm việc, em gợi ý '+preferred.room.name+' theo thông tin đã xác nhận.':'So sánh giá toàn kỳ và các tiện nghi đã xác nhận dưới đây.'
      }
      for(const card of out.roomCards){
        if([card.hotelName,card.room.name,card.room.policy.summary].some(v=>privateText(v)||/bo qua/i.test(normalize(v))))throw Error('UNSAFE_DATA')
        evidence(preview?'PRICE_PREVIEW':'CATALOG',card.room.id,card.room.version,card.price.totalVnd+' ₫ · Toàn kỳ')
        if(!preview)action('OPEN_ROOM',card.room.id,'Chi tiết')
        action('REVIEW_QUOTE',card.room.id,'Đặt phòng')
      }
      if(fitted&&named.length<1){
        const about=await aboutHotels(db,out.roomCards.map((x:any)=>x.room.hotelId))
        out.fit=out.roomCards.map((x:any)=>cardFit(x.room.id,about.get(x.room.hotelId),fitted!.get(x.room.id)!.reasons)).filter((x:any)=>x.reasons.length||x.highlights.length)
      }
      // Search answers may carry labelled paid hotels, hidden from the model. The app shows them first and each hotel once.
      if(!semantic&&independent&&tool==='search_rooms'&&!selection.compare&&named.length<1)
        ads=await sponsor(db,result.items,card=>fitted?.get(card.room.id)?.reasons??[])
    }
  }
  return {ads}
}
