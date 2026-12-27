import {useEffect} from 'react'
import {AppState} from 'react-native'
import {session} from '../../../core/session/native'
import type {Context} from '../../../core/session/session'
import {selectedPage} from '../../../data/selected-page'
import {browse,comparison} from '../../../data/slices'
import {store} from '../../../data/store'
import {picks,type Result,signature} from '../../../domain/catalog'
import {validateDraft} from '../../../domain/criteria'
import {meta} from '../criteria-text'
import {borrowed,borrowNeeds,returnNeeds,sync} from '../sync-context'
import type {StayCard} from '../stay-card'
import {asksAgain,id,type Input,type Turn} from '../turn'
import type {ChatState} from './useChatState'

export type ChatTurns=ReturnType<typeof useChatTurns>
/** Sends a question, waits for its answer, and applies a proposal the guest accepted. */
export function useChatTurns(state:ChatState){
 const {active,blocked,busy,confirm,conflict,ctx,current,edit,epoch,follow,hide,home,list,online,parent,persist,quote,
   remember,retry,run,say,setConflict,setContext,setRefresh,text,tick,turns}=state
 useEffect(()=>{
   if(!active||!online)return
   const n=epoch.current
   let live=true,fetching=false
   const timer=setInterval(async()=>{
     if(AppState.currentState!=='active'||fetching||busy.current)return
     fetching=true
     try{
       const row=await session.request<Turn>('assistant/turns/'+active.id)
       if(!live||busy.current||!current(n)||ctx!==session.context||row.id!==active.id)return
       // The same step again changes nothing on screen.
       list(old=>old.some(x=>x.id===row.id&&(row.state!=='PROCESSING'||x.state!==row.state||x.stage!==row.stage))?old.map(x=>x.id===row.id?row:x):old)
       if(row.state!=='PROCESSING'&&session.privateCache.get('chat.workflow')===row.id)session.privateCache.delete('chat.workflow')
       if(retry?.turnId===row.id&&row.state!=='PROCESSING'&&current(n)){
         await persist()
         if(!current(n))return
         remember(undefined);edit('')
       }
       if(row.response?.proposedPatch?.requiresConfirmation===false&&row.contextRevision===ctx?.revision)
         void run(k=>apply(row,k))
     }catch{if(live&&current(n))say('Chưa lấy được phản hồi. Bạn có thể dừng hoặc quay về tìm phòng.')}
     finally{fetching=false}
   },2000)
   return ()=>{live=false;clearInterval(timer)}
 },[active?.id,online,ctx])
 async function send(n:number,again?:Input,phrase=text,context=session.context){
   if(again?.lookupOnly)throw Error('obsolete')
   if(again&&again.contextId!==context?.id)throw Error('stale')
   if(conflict)throw Error('stale')
   // The guest is back in the conversation, so it goes on from its own needs and not from the older hotel's.
   if(!again&&context&&borrowed()){
     const back=await returnNeeds(context,()=>current(n))
     if(!current(n))return
     if(back){context=back;setContext(back)}
   }
   if(context?.expiresAt&&Date.parse(context.expiresAt)<=Date.now()){tick(Date.now());return}
   const criteria=validateDraft(store.getState().search.localDraft).criteria
   if(!again&&context&&!context.scope.bookingId&&criteria&&signature(criteria)!==signature(context.criteria)){
     say('Nhu cầu trên biểu mẫu chưa đồng bộ. Hãy xác nhận ở Tìm phòng trước khi hỏi.');return
   }
   if(!context){
     if(!criteria)throw Error('fields')
     await session.sync(criteria)
     context=session.context
     if(!current(n)||!context)return
     setContext(context)
   }
   if(context!==session.context||again&&again.contextId!==context.id)throw Error('stale')
   const result=store.getState().browse
   const anchor=turns.at(-1)
   const reply=anchor&&anchor.id===parent.current&&anchor.contextId===context.id&&
     (anchor.displayV1?.ackRevision??anchor.contextRevision)===context.revision
   const input:Input=again??{...(reply?{parentTurnId:anchor.id}:{}),turnId:id(),contextId:context.id,contextRevision:context.revision,text:phrase,
     inputSource:'TEXT',analysisId:null,resultSetId:result.contextId===context.id&&!result.dirty&&result.result?.contextRevision===context.revision&&Date.parse(result.result.expiresAt)>Date.now()?result.result.resultSetId:null}
   follow.current=true;await persist(input);if(!current(n)||session.context!==context)return;remember(input);session.privateCache.set('chat.workflow',input.turnId)
   try{
     const row=await session.request<Turn>('assistant/turns','POST',input)
     if(!current(n)||session.context!==context||row.id!==input.turnId||row.contextId!==input.contextId)return
     parent.current=row.id
     session.privateCache.set('chat.workflow',row.id)
     confirm('')
     await persist(undefined,input);if(!current(n))return;remember(undefined);edit('');list(old=>[...old.filter(x=>x.id!==row.id),row])
   }catch(e){if(current(n)&&['RATE_LIMITED','INVALID_INPUT','CONTEXT_STALE','TURN_IN_PROGRESS','NOT_FOUND'].includes((e as Error).message)){await persist(undefined,input);if(current(n))remember(undefined)}throw e}
 }
 async function apply(row:Turn,n:number){
   const proposal=row.response.proposedPatch
   if(blocked||!ctx||ctx!==session.context||ctx.id!==row.contextId||ctx.revision!==proposal.baseRevision)throw Error('stale')
   let next:Context
   try{next=await session.request<Context>('contexts/'+ctx.id,'PATCH',{expectedRevision:ctx.revision,criteria:proposal.criteria,
     scope:ctx.scope,source:'CHAT_CONFIRMED',proposalId:proposal.proposalId,...(row.displayV1?{continuationTurnId:row.id}:{})})}catch(e){
     if(!current(n)||session.context!==ctx)throw e
     next=await session.request<Context>('contexts/'+ctx.id)
     const expected=ctx.revision+Number(signature(ctx.criteria)!==signature(proposal.criteria))
     if(!current(n)||ctx!==session.context||next.id!==ctx.id||next.scope.bookingId!==ctx.scope.bookingId||next.scope.stayId!==ctx.scope.stayId)throw e
     if(next.revision!==expected||signature(next.criteria)!==signature(proposal.criteria)){
       if(next.revision>ctx.revision){
         setConflict(next);hide(row.id);say('Nhu cầu đã thay đổi trên máy chủ. Bản trên máy chưa bị ghi đè.');return
       }
       throw e
     }
     const receipt=await session.request<Turn>('assistant/turns/'+row.id)
     if(receipt.response?.proposedPatch?.proposalId!==proposal.proposalId||receipt.response.proposedPatch.appliedRevision!==expected)throw e
   }
   if(!current(n)||ctx!==session.context||next.id!==ctx.id||next.revision<ctx.revision||next.revision>ctx.revision+1||signature(next.criteria)!==signature(proposal.criteria))return
   session.context=next;setContext(next);sync(next);hide(row.id);say('Đã cập nhật nhu cầu tìm phòng.')
   if(row.displayV1){
     list(rows=>rows.map(t=>t.id===row.id?{...t,displayV1:{...row.displayV1!,criteria:next.criteria,ackRevision:next.revision}}:t))
     confirm('')
   }else confirm('Đã cập nhật nhu cầu tìm phòng · '+meta(next.criteria))
   if(asksAgain(row)){await send(n,undefined,row.userText,next);return}
   if(next.criteria.checkIn&&next.criteria.checkOut&&(!row.displayV1||row.displayV1.resume||proposal.criteria.sort!==ctx.criteria.sort)){
     const page=await selectedPage(next,[],()=>current(n),row.displayV1?.resume?row.id:undefined)
     if(!current(n)||session.context!==next)return
     const key=signature(next.criteria)
     store.dispatch(comparison.actions.choose({ids:[],fingerprint:key,resultSetId:page.resultSetId}))
     store.dispatch(browse.actions.change({page:'results',result:page,contextId:next.id,dirty:false,key,ready:false,origin:'results'}))
     follow.current=true;setRefresh({turnId:row.id,page})
   }
 }
 /** Opens a suggested hotel, or its quote. The needs of that answer are used, so today's filters never stand in the way. */
 async function detail(card:StayCard,n:number,review:boolean,asked?:Context['criteria']){
   let own=ctx
   const {room,hotelName,combo}=card,want=asked??own?.criteria
   if(blocked||!own||!want||session.context!==own||own.scope.bookingId)throw Error('stale')
   const form=validateDraft(store.getState().search.localDraft).criteria
   if(signature(want)!==signature(own.criteria)||!form||signature(form)!==signature(own.criteria)){
     own=await borrowNeeds(own,want,()=>current(n))
     if(!current(n)||session.context!==own)return
     setContext(own)
   }
   let page:Result,found=!combo
   try{page=await selectedPage(own,combo?[]:[room.id],()=>current(n))}catch(e){
     if((e as Error).message!=='ROOM_NOT_IN_RESULTS')throw e
     if(review){
       const back=await returnNeeds(own,()=>current(n))
       if(!current(n))return
       if(back)setContext(back)
       say('Phòng này không còn trống cho '+meta(own.criteria)+'.');return
     }
     found=false
     page=await selectedPage(own,[],()=>current(n))
   }
   if(!current(n)||session.context!==own||own.expiresAt&&Date.parse(own.expiresAt)<=Date.now())return
   const key=signature(own.criteria)
   store.dispatch(comparison.actions.choose({ids:[],fingerprint:key,resultSetId:page.resultSetId}))
   // A combo, or a room that is no longer free, opens the hotel with every room and its state.
   store.dispatch(browse.actions.change({page:review&&combo?'results':found?'room':'hotel',key,...(review&&combo?{}:{roomId:room.id}),card:found||review?undefined:{room,hotelName},hotelFirst:!found&&!review,
     contextId:own.id,result:page,dirty:false,ready:false,origin:'results',fromChat:!review}))
   if(review)quote(room.id,combo&&picks(combo))
   else home()
 }
 return {apply,detail,send}
}
