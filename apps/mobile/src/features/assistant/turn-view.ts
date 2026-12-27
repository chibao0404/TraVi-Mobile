import {vnd,vnDay} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import {type Combo,signature} from '../../domain/catalog'
import {tripLines} from '../../domain/trip'
import {meta} from './criteria-text'
import type {AssistantModel} from './hooks/useAssistant'
import {comboText,type StayCard} from './stay-card'
import type {Turn} from './turn'

export type TurnView=ReturnType<typeof turnView>
/** Search results list combos apart. The chat shows one like a room card. */
const asCard=(combo:Combo):StayCard=>({room:combo.rooms[0].room,hotelName:combo.hotelName,combo,
 price:{currency:'VND',includesTaxAndFees:'YES',totalVnd:combo.totalVnd,flashSale:combo.flashSale,nights:[]}})
/** Which of a turn's time limits have passed. The turn is drawn again only when this changes, not at every clock tick. */
export function turnAge(row:Turn,clock:number,refresh?:AssistantModel['refresh']){
 const now=Math.max(clock,Date.now()),created=Date.parse(row.createdAt)
 const patches=[row.response?.proposedPatch?.expiresAt,row.displayV1?.result?.expiresAt,refresh?.page.expiresAt]
 return [created+300000<=now,...patches.map(x=>!!x&&Date.parse(x)<=now),vnDay()].join()
}
/** Reads one turn against the current context: is it still valid, what was confirmed, and what may be pressed. */
export function turnView(row:Turn,chat:AssistantModel){
 const {blocked,clock,conflict,ctx,receipt,refresh,turns}=chat
 const snapshot=row.displayV1
 const previous=snapshot?.result
 const recorded=snapshot?.ackRevision!=null
 const displayCriteria=snapshot?.criteria??row.criteria
 const asked=(recorded?snapshot?.criteria:row.criteria)??snapshot?.criteria
 const slots=snapshot?.slots
 const facts=recorded&&displayCriteria?[
   snapshot.ackRevision===row.contextRevision?'Đã xác nhận, giữ nguyên':'Đã cập nhật nhu cầu',
   meta(displayCriteria),slots?.amount&&slots.unit==='NIGHT'?vnd(slots.amount)+' mỗi đêm (trung bình)':'',displayCriteria.checkIn&&displayCriteria.checkOut?
    (Date.parse(displayCriteria.checkOut)-Date.parse(displayCriteria.checkIn))/86400000+' đêm':'',
   displayCriteria.budgetTotalVnd?vnd(displayCriteria.budgetTotalVnd)+' toàn kỳ':'Chưa giới hạn'
 ].filter(Boolean).join(' · '):''
 const updated=previous?{...previous,contextRevision:snapshot?.ackRevision}:refresh&&refresh.contextId===ctx?.id&&refresh.turnId===row.id&&ctx?.revision===refresh.page.contextRevision?refresh.page:null
 const r=updated?{...row.response,summary:updated.items.length||updated.combos?.length?'Kết quả theo nhu cầu vừa xác nhận.':'Chưa có phòng phù hợp với nhu cầu này.',roomCards:updated.items.length?updated.items.slice(0,3):(updated.combos??[]).slice(0,3).map(asCard),proposedPatch:null}:row.response
 const permits=(type:string,id:string)=>r?.actions?.some((action:{type:string,resourceId:string})=>action.type===type&&action.resourceId===id)
 const p=r?.proposedPatch
 // Opening an older hotel changes the needs and puts them back, so equal needs count as the same ones.
 const same=ctx?.revision===row.contextRevision||!recorded&&!!row.criteria&&!!ctx&&signature(row.criteria)===signature(ctx.criteria)
 const expired=p&&(p.baseRevision!=null&&p.baseRevision!==ctx?.revision||Date.parse(p.expiresAt??row.createdAt)+(!p.expiresAt?300000:0)<=Math.max(clock,Date.now())||p.appliedRevision!=null)
 const validUntil=updated?Date.parse(updated.expiresAt):r?.resultSetId?Date.parse(row.createdAt)+300000:Infinity
 const fresh=validUntil>Math.max(clock,Date.now())&&!blocked&&!conflict&&ctx===session.context&&ctx?.id===row.contextId&&(updated?ctx?.revision===updated.contextRevision:!recorded&&same)&&row===turns.at(-1)
 // Any hotel shown before still opens. Price and rooms are read again with the needs of that answer.
 const gone=!!asked?.checkIn&&asked.checkIn<vnDay()
 const here=!blocked&&!conflict&&!!ctx&&ctx===session.context&&ctx.id===row.contextId
 const usable=fresh||here&&!!asked&&!gone
 // Looking is always allowed. Dates that have passed are replaced by the ones the guest has now.
 const viewable=usable||here
 const oldLabel=gone?'Ngày ở của gợi ý này đã qua':validUntil<=Math.max(clock,Date.now())?'Kết quả đã cũ':ctx&&(recorded?snapshot?.ackRevision!==ctx.revision:!same)?'Phản hồi theo tiêu chí cũ':'Phản hồi trước đó'
 const ackText=facts||(updated?receipt:'')
 // Confirmed criteria bring new results, so the paid hotels of the old ones no longer count.
 const ads:{campaignId:string,card:StayCard}[]=updated||ctx?.scope.bookingId?[]:r?.sponsored??[]
 const line=(card:StayCard)=>[comboText(card.combo)||card.room.name,card.hotelName,card.price&&vnd(card.price.totalVnd)].filter(Boolean).join(' · ')
 const copyText=r?[!fresh&&oldLabel,!recorded&&displayCriteria&&r.roomCards.length>0&&meta(displayCriteria),updated&&row.response.summary,ackText,r.summary,
   ...ads.map(a=>line(a.card)+' · Được tài trợ'),...r.roomCards.filter((card:StayCard)=>!ads.some(a=>a.card.hotelName===card.hotelName)).map(line),
   r.roomCards.length+ads.length>0&&'Giá toàn kỳ · Chưa giữ phòng',
   ...(r.trip?tripLines(r.trip.plan):[]),
   ...r.evidence.filter((item:any)=>item.kind==='WEATHER').map((item:any)=>item.excerpt),
   ...(r.warnings??[])
 ].filter(Boolean).join('\n'):''
 return {ackText,ads,asked:gone?undefined:asked,usable,viewable,same,copyText,displayCriteria,expired,fresh,oldLabel,p,permits,r,recorded,slots,updated,validUntil}
}
