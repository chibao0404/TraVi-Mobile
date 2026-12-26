import {useState} from 'react'
import {vnd} from '../../../core/i18n/vi'
import {session} from '../../../core/session/native'
import {blankScope,type Context} from '../../../core/session/session'
import {changeScope,store} from '../../../data/store'
import type {Booking} from '../../../domain/booking'
import type {Room} from '../../../domain/catalog'
import {formOf,validateDraft} from '../../../domain/criteria'
import type {Stay} from '../../../domain/stay'
import {meta,period,status} from '../criteria-text'
import {sync} from '../sync-context'
import type {Choice} from '../turn'
import type {ChatHistory} from './useChatHistory'
import type {ChatState} from './useChatState'
import type {ChatClarification} from './useClarification'

export type ChatSources=ReturnType<typeof useChatSources>
/** Which search, saved stay or booking the assistant talks about, and moving between them. */
export function useChatSources(state:ChatState,chatHistory:ChatHistory,clarification:ChatClarification){
 const {active,blocked,confirm,ctx,current,deny,edit,epoch,list,lost,more,open,parent,registered,remember,retry,say,
   setConflict,setContext,setRefresh,stop,text}=state
 const {history,reconcile,recover}=chatHistory
 const {bind,saveDates}=clarification
 const [bookingLabel,setBooking]=useState(()=>ctx?.scope.bookingId?String(session.privateCache.get('chat.label.'+ctx.scope.bookingId)??''):'')
 const [choices,options]=useState<Choice[]>([]),[choice,pick]=useState<Choice>()
 const [pages,setPages]=useState<Record<string,string|null>>({})
 async function locatePending(n:number){
   if(!retry)return
   let previous:Context
   try{previous=await session.request<Context>('contexts/'+retry.contextId)}
   catch(e){
     if(!current(n)||(e as Error).message!=='NOT_FOUND')throw e
     await reconcile(retry,n)
     if(current(n))lost(retry.turnId)
     return
   }
   if(!current(n)||previous.id!==retry.contextId||session.context!==ctx)return
   const {stayId,bookingId}=previous.scope
   if(stayId||bookingId){
     await choose(n)
     if(!current(n))return
     session.privateCache.set('chat.pendingScope',previous)
     say('Chọn lại nguồn của yêu cầu trước để kiểm tra. Không gửi lại tự động.')
     return
   }
   session.privateCache.set('chat.context.search',previous.id)
   if(ctx?.scope.bookingId||session.origin)await switchTo(n,{label:'Nhu cầu đang tìm',detail:''})
   else{
     if(active)await stop()
     if(!current(n)||session.context!==ctx)return
     changeScope(undefined,formOf(previous.criteria))
     session.context=previous;sync(previous);setContext(previous);list([]);edit(retry.text)
     await history(previous,n)
   }
 }
 async function choose(n:number){
   const independent=!session.origin&&!ctx?.scope.bookingId?ctx?.criteria??validateDraft(store.getState().search.localDraft).criteria:session.privateCache.get('chat.independent') as Context['criteria']|undefined
   const rows:Choice[]=[{label:'Nhu cầu đang tìm',detail:independent?meta(independent):'Tìm phòng độc lập'}]
   if(current(n)){options(rows.slice());pick(rows.find(matchesSource));open('scope');setPages({})}
   if(!registered)return
   for(const kind of ['stays','bookings'] as const)await loadGroup(n,kind,null,rows)
 }
 async function loadGroup(n:number,kind:'stays'|'bookings',token:string|null,source=choices){
   const rows=source.slice()
   const live=()=>current(n)&&ctx===session.context
   try{
     const activeId=kind==='stays'?session.origin?.id:ctx?.scope.bookingId
     const fetchPage=(count:number,after:string|null)=>session.request<{items:(Stay|Booking)[],nextCursor:string|null}>(kind+'?limit='+count+(after?'&cursor='+encodeURIComponent(after):''))
     const page=await fetchPage(!token&&activeId?2:3,token)
     if(!live())return
     const items=page.items.slice()
     if(!token&&activeId&&items.some(x=>x.id===activeId)&&page.nextCursor){
       const extra=await fetchPage(1,page.nextCursor)
       if(!live())return
       items.push(...extra.items);page.nextCursor=extra.nextCursor
     }
     if(!token&&activeId&&!items.some(x=>x.id===activeId)){
       const selected=await session.request<Stay|Booking>(kind+'/'+activeId)
       if(!live()||selected.id!==activeId)throw Error('obsolete')
       items.unshift(selected)
     }
     for(const value of items){
       if(!live())return
       if(rows.some(x=>x.stay?.id===value.id||x.booking?.id===value.id))continue
       if(kind==='stays'){
         const stay=value as Stay
         rows.push({stay,label:stay.label,detail:[period(stay.criteria),stay.criteria.guests+' khách',(stay.candidateRoomIds?.length??0)+' phương án',stay.criteria.budgetTotalVnd?vnd(stay.criteria.budgetTotalVnd):'Chưa đặt ngân sách'].join(' · ')})
       }else{
         const booking=value as Booking
         let label='Đặt phòng #'+booking.id.slice(0,8)
         let link=booking.stayId?'Chưa tải được kỳ liên kết':'Đặt phòng độc lập'
         try{
           if(booking.roomId){
             const room=await session.request<Room>('rooms/'+booking.roomId)
             if(!live()||room.id!==booking.roomId)throw Error('obsolete')
             const hotel=await session.request<{id:string,name:string}>('hotels/'+room.hotelId)
             if(!live()||hotel.id!==room.hotelId)throw Error('obsolete')
             label=room.name+' · '+hotel.name
           }
         }catch{if(!live())return}
         try{
           if(booking.stayId){
             const stay=rows.find(x=>x.stay?.id===booking.stayId)?.stay??await session.request<Stay>('stays/'+booking.stayId)
             if(stay.id===booking.stayId)link=stay.label
           }
         }catch{if(!live())return}
         rows.push({booking,label,detail:[status[booking.status]??'Chưa rõ trạng thái',booking.criteria.guests+' khách',link,'#'+booking.id.slice(0,8)].join(' · ')})
       }
     }
     if(!live())return
     source.splice(0,source.length,...rows)
     options(rows.slice())
     if(!token&&rows.find(matchesSource))pick(rows.find(matchesSource))
     setPages(old=>({...old,[kind]:page.nextCursor??null}))
   }catch{if(live())setPages(old=>({...old,[kind]:'!'+(token??'')}))}
 }
 function matchesSource(item:Choice){
   return (item.stay?.id??null)===(ctx?.scope.stayId??session.origin?.id??null)&&(item.booking?.id??null)===(ctx?.scope.bookingId??null)
 }
 async function switchTo(n:number,item:Choice){
   if(!blocked&&matchesSource(item)&&(!retry||retry.contextId===ctx?.id)&&(!item.stay||item.stay.revision===session.origin?.revision)){open('');return}
   if(retry&&retry.contextId===ctx?.id)throw Error('pending')
   if(!session.origin&&!ctx?.scope.bookingId){
     const independent=ctx?.criteria??validateDraft(store.getState().search.localDraft).criteria
     if(independent)session.privateCache.set('chat.independent',independent)
   }
   await stop()
   if(!current(n)||ctx!==session.context)return
   if(!blocked&&!retry&&!item.stay&&!item.booking&&!session.origin&&!session.context?.scope.bookingId){open('');if(ctx)await history(ctx,n);return}
   const {stay,booking:b}=item
   const key=b?'booking:'+b.id:stay?'stay:'+stay.id+':'+stay.revision:'search'
   const oldKey=ctx?.scope.bookingId?'booking:'+ctx.scope.bookingId:session.origin?'stay:'+session.origin.id+':'+session.origin.revision:'search'
   if(ctx)session.privateCache.set('chat.context.'+oldKey,ctx.id)
   const priorScope=session.privateCache.get('chat.pendingScope') as Context|undefined
   const prior=priorScope&&priorScope.id===retry?.contextId&&priorScope.scope.stayId===(stay?.id??null)&&priorScope.scope.bookingId===(b?.id??null)?priorScope.id:session.privateCache.get('chat.context.'+key)
   let restored:Context|undefined
   if(!(blocked&&matchesSource(item))&&typeof prior==='string'){
     try{restored=await session.request<Context>('contexts/'+prior)}
     catch(error){if((error as Error).message!=='NOT_FOUND')throw error}
     if(!current(n))return
     if(restored&&(restored.scope.stayId!==(stay?.id??null)||restored.scope.bookingId!==(b?.id??null)))throw Error('obsolete')
   }
   const independent=session.privateCache.get('chat.independent') as Context['criteria']|undefined
   const criteria=b?.criteria??stay?.criteria??independent
   if(!criteria&&!restored&&!b&&!stay){
     changeScope();session.context=undefined
   }else{
     if(!restored&&criteria&&!validateDraft(formOf(criteria)).criteria)throw Error('fields')
     const next=restored??await session.request<Context>('contexts','POST',{criteria,scope:{...blankScope,bookingId:b?.id??null,stayId:stay?.id??null}})
     if(!current(n)||session.context!==ctx)return
     if(next.scope.bookingId!==(b?.id??null)||next.scope.stayId!==(stay?.id??null))throw Error('scope')
     changeScope(stay?{id:stay.id,revision:stay.revision,criteria:stay.criteria,label:stay.label}:undefined,b?undefined:formOf(next.criteria))
     session.context=next
     if(!b)sync(next)
   }
   if(b)session.privateCache.set('chat.label.'+b.id,item.label+' · '+item.detail)
   setBooking(b?item.label+' · '+(status[b.status]??'Chưa rõ trạng thái'):'');setConflict(undefined)
   parent.current=undefined
   epoch.current++;list([]);edit(blocked&&matchesSource(item)?text:'');remember(undefined);more(null);open('');setContext(session.context)
   setRefresh(undefined);deny('');confirm('');bind(undefined);saveDates(undefined)
   await recover(epoch.current)
 }
 return {bookingLabel,choice,choices,choose,loadGroup,locatePending,pages,pick,switchTo}
}
