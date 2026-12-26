import {useState} from 'react'
import {vnd} from '../../../core/i18n/vi'
import {session} from '../../../core/session/native'
import type {Context} from '../../../core/session/session'
import {selectedPage} from '../../../data/selected-page'
import {browse} from '../../../data/slices'
import {store} from '../../../data/store'
import {signature} from '../../../domain/catalog'
import {formOf,validateDraft} from '../../../domain/criteria'
import {meta} from '../criteria-text'
import {sync} from '../sync-context'
import {asksAgain,type SlotSet,type Turn} from '../turn'
import type {ChatHistory} from './useChatHistory'
import type {ChatState} from './useChatState'
import type {ChatTurns} from './useChatTurns'

export type Clarification={row:Turn,base:Context,amount?:number,nightly?:number,unit?:string,resume:boolean,owner:string|undefined,gen:number}
export type ChatClarification=ReturnType<typeof useClarification>
/** The follow-up a turn asks for (dates, guests, budget), confirmed by the guest before it changes the search. */
export function useClarification(state:ChatState,chatHistory:ChatHistory,chatTurns:ChatTurns){
 const {blocked,confirm,ctx,current,failed,follow,generation,list,onlineNow,open,principal,say,setConflict,setContext,
   setRefresh,showPage,turns}=state
 const {history}=chatHistory
 const {send}=chatTurns
 const [intent,bind]=useState<Clarification>()
 const [resolvedDates,saveDates]=useState<Context['criteria']>()
 const eligible=(row:Turn)=>(!row.displayV1?.slots||Date.parse(row.displayV1.slots.until)>Date.now())&&!blocked&&!!ctx&&ctx===session.context&&row===turns.at(-1)&&row.contextId===ctx.id&&row.contextRevision===ctx.revision&&
    !ctx.scope.stayId&&!ctx.scope.bookingId&&!session.origin&&row.state==='COMPLETED'&&Date.parse(row.createdAt)+300000>Date.now()&&
    (!ctx.expiresAt||Date.parse(ctx.expiresAt)>Date.now())&&!session.privateCache.has('used.'+row.id)
 function clarify(row:Turn,field:string,amount?:number,nightly?:number,unit?:string){
   if(!eligible(row)||!ctx){say('Hãy kiểm tra lại nhu cầu ở Tìm phòng.');return}
   const resume=row.response.actions.some((a:any)=>a.type==='EDIT_SEARCH'&&a.resourceId===row.id&&a.label==='Xác nhận và tiếp tục')
   bind({row,base:ctx,amount,nightly,unit,resume,owner:principal,gen:generation})
   saveDates(row.displayV1?.guests?{...ctx.criteria,guests:row.displayV1.guests}:undefined)
   open(field==='amount'&&resume&&(!ctx.criteria.checkIn||!ctx.criteria.checkOut)?'dates':field)
 }
 function reviewSlots(row:Turn,selected?:Context['criteria'],unit?:SlotSet['unit']){
   if(!ctx||!eligible(row)||!row.displayV1?.slots)return
   const slots=row.displayV1.slots
   const next={...ctx.criteria,guests:slots.guests??ctx.criteria.guests,
     checkIn:selected?.checkIn??slots.arrival??ctx.criteria.checkIn,
     checkOut:selected?.checkOut??slots.departure??ctx.criteria.checkOut,
     preferences:ctx.criteria.preferences.slice()}
   for(const attribute of slots.preferences??[]){
     if(!next.preferences.some(p=>p.attribute===attribute))next.preferences.push({attribute,value:true,source:'FORM',analysisId:null})
   }
   const job={row,base:ctx,resume:row.displayV1.resume,owner:principal,gen:generation}
   saveDates(next);bind(job)
   if(!selected&&slots.needsDates){
     if(next.checkIn&&next.checkOut&&next.checkIn>=next.checkOut)saveDates({...next,checkOut:null})
     open('dates');return
   }
   const basis=slots.unit??unit
   if(slots.amount&&!basis){open('unit');return}
   const nights=(Date.parse(next.checkOut!)-Date.parse(next.checkIn!))/86400000
   if(slots.amount)next.budgetTotalVnd=slots.amount*(basis==='NIGHT'?nights:1)
   if(!Number.isInteger(nights)||nights<1||nights>366||!validateDraft(formOf(next)).criteria||
       (next.budgetTotalVnd??0)>2147483647){
     open('');say('Kiểm tra lại ngày ở và tổng ngân sách trước khi tiếp tục.');return
   }
   bind({...job,unit:basis})
   saveDates({...next});open('review')
 }
 async function complete(n:number,next:Context['criteria'],job:Clarification){
   const {row,base}=job
   const valid=()=>onlineNow.current&&current(n)&&session.context===base&&eligible(row)&&job.gen===session.generation&&job.owner===session.port.uid()
   const draft=validateDraft(store.getState().search.localDraft).criteria
   if(!valid()||!draft||signature(draft)!==signature(base.criteria)){
     if(current(n))say('Chưa xác minh được tiêu chí hiện tại. Hãy kiểm tra lại ở Tìm phòng.')
     return
   }
   const latest=await session.request<{items:Turn[]}>('contexts/'+base.id+'/turns?limit=1')
   const first=latest.items[0]
   if(!valid()||first?.id!==row.id||first.state!=='COMPLETED'||first.contextRevision!==base.revision||first.contextId!==base.id){
     if(current(n))say('Chưa xác minh được lượt hỏi mới nhất. Hãy kiểm tra lại ở Tìm phòng.')
     return
   }
   const canonical=(slots?:SlotSet)=>slots&&JSON.stringify(slots,Object.keys(slots).sort())
   if(first.displayV1?.ackRevision!=null||canonical(first.displayV1?.slots)!==canonical(row.displayV1?.slots)){
     await history(base,n);return
   }
   if(!first.response?.actions?.every((action:any,index:number)=>action.type===row.response.actions[index]?.type&&action.resourceId===row.response.actions[index]?.resourceId&&action.label===row.response.actions[index]?.label)||first.response.actions.length!==row.response.actions.length)throw Error('obsolete')
   const mark='used.'+row.id
   session.privateCache.set(mark,Date.parse(row.createdAt)+300000)
   for(const [key,until] of session.privateCache)if(key.startsWith('used.')&&typeof until==='number'&&until<Date.now())session.privateCache.delete(key)
   const changed=signature(next)!==signature(base.criteria)
   try{
     let ack:Context
     try{ack=await session.request<Context>('contexts/'+base.id,'PATCH',{expectedRevision:base.revision,criteria:next,scope:base.scope,source:'FORM',proposalId:null,...(row.displayV1?.slots?.amount?{budgetUnit:job.unit}:{}),...(row.displayV1?{continuationTurnId:row.id}:{})})
     }catch(error){
       if(!row.displayV1||!current(n)||session.context!==base||!onlineNow.current||
          ['CONTEXT_STALE','RATE_LIMITED','AUTH_REQUIRED','INVALID_INPUT','NOT_FOUND'].includes((error as Error).message))throw error
       const proof=await session.request<Turn>('assistant/turns/'+row.id)
       if(!current(n)||session.context!==base||proof.id!==row.id||proof.contextId!==base.id||
          proof.displayV1?.ackRevision!==base.revision+Number(changed)||
          signature(proof.displayV1.criteria)!==signature(next))throw error
       ack=await session.request<Context>('contexts/'+base.id)
     }
     const trusted=()=>onlineNow.current&&current(n)&&!session.origin&&session.port.uid()===job.owner&&(!ack.expiresAt||Date.parse(ack.expiresAt)>Date.now())&&Date.parse(row.createdAt)+300000>Date.now()
     if(!trusted()||session.context!==base||ack.id!==base.id||ack.scope.bookingId||ack.scope.stayId||
       ack.revision!==base.revision+Number(changed)||signature(ack.criteria)!==signature(next))throw Error('obsolete')
     session.context=ack;sync(ack);setContext(ack);bind(undefined);saveDates(undefined)
     follow.current=true
     confirm((changed?'Đã cập nhật nhu cầu tìm phòng':'Đã xác nhận nhu cầu')+' · '+meta(ack.criteria)+(ack.criteria.checkIn&&ack.criteria.checkOut?' · '+(Date.parse(ack.criteria.checkOut)-Date.parse(ack.criteria.checkIn))/86400000+' đêm':'')+(ack.criteria.budgetTotalVnd?' · '+vnd(ack.criteria.budgetTotalVnd)+' toàn kỳ':''))
     if(row.displayV1){
       const displayV1={...row.displayV1,criteria:ack.criteria,ackRevision:ack.revision}
       if(displayV1.slots?.amount)displayV1.slots={...displayV1.slots,unit:job.unit as SlotSet['unit']}
       list(rows=>rows.map(item=>item.id===row.id?{...item,displayV1}:item))
       confirm('')
     }
     if(asksAgain(row)){await send(n,undefined,row.userText,ack);return}
     if(!job.resume){showPage(undefined);say('Đã xác nhận. Bạn có thể tìm phòng theo nhu cầu này.');return}
     if(!ack.criteria.checkIn||!ack.criteria.checkOut||!ack.criteria.guests){say('Hãy bổ sung tiêu chí còn thiếu ở Tìm phòng.');return}
     const latestAfter=await session.request<{items:Turn[]}>('contexts/'+base.id+'/turns?limit=1')
     if(!trusted()||session.context!==ack||latestAfter.items[0]?.id!==row.id||latestAfter.items[0]?.state!=='COMPLETED')throw Error('obsolete')
     const page=await selectedPage(ack,[],trusted,row.displayV1?row.id:undefined)
     if(!trusted()||session.context!==ack)return
     const key=signature(ack.criteria)
     store.dispatch(browse.actions.change({page:'results',result:page,contextId:ack.id,dirty:false,key,ready:false,origin:'results'}))
     setRefresh({turnId:row.id,page})
   }catch(e){
     if(!current(n))return
     if(session.context!==base&&session.context?.id===base.id){
       say('Đã xác nhận nhu cầu, chưa nhận được kết quả mới. Hãy tải lại lịch sử.')
       failed(true);return
     }
     if((e as Error).message==='NOT_FOUND')throw e
     if((e as Error).message==='CONTEXT_STALE'){
       const latest=await session.request<Context>('contexts/'+base.id)
       if(current(n)&&session.context===base&&latest.id===base.id)setConflict(latest)
     }
     say('Chưa xác minh được kết quả. Mở Tìm phòng để kiểm tra trước khi tìm lại.')
   }
 }
 return {bind,clarify,complete,eligible,intent,resolvedDates,reviewSlots,saveDates}
}
