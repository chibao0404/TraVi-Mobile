import {useEffect} from 'react'
import {AppState} from 'react-native'
import {session} from '../../../core/session/native'
import type {Context} from '../../../core/session/session'
import {meta} from '../criteria-text'
import {borrowed,returnNeeds,sync} from '../sync-context'
import type {Input,Turn} from '../turn'
import type {ChatState,FollowUp} from './useChatState'

export type ChatHistory=ReturnType<typeof useChatHistory>
/** Loads earlier turns and settles a request whose answer never arrived. It never sends that request again by itself. */
export function useChatHistory(state:ChatState){
 const {blocked,busy,confirm,ctx,current,deny,edit,epoch,failed,journalKey,list,lost,more,mounted,online,persist,
   remember,restore,retry,run,say,setConflict,setContext,showPage,tick}=state
 async function reconcile(input:Input,n:number){
   const original=session.context
   const valid=()=>current(n)&&session.context===original
   try{
     const receipt=await session.request<Turn>('assistant/turns/'+input.turnId)
     if(!valid()||receipt.id!==input.turnId||receipt.contextId!==input.contextId)return
     if(receipt.contextId===original?.id)list(old=>[...old.filter(t=>t.id!==receipt.id),receipt])
     if(receipt.state==='PROCESSING'){say('Yêu cầu đang được xử lý.');return}
     if(!['COMPLETED','FAILED','STALE','CANCELLED'].includes(receipt.state))return
     await persist(undefined,input)
     if(!valid())return
     remember(undefined);if(!input.lookupOnly)edit('')
     say(receipt.state==='COMPLETED'?'Đã nhận phản hồi của yêu cầu trước.':'Yêu cầu trước đã kết thúc, không có kết quả mới.')
   }catch(error){
     if(!valid())return
     if((error as Error).message!=='NOT_FOUND')throw error
     say('Chưa xác minh được kết quả. Không tự gửi lại.')
   }
 }
 async function recover(n:number){
   const uid=session.port?.uid?.()
   const raw=uid&&session.port?.load?await session.port.load(journalKey(uid)):null
   if(!current(n))return
   let context=session.context
   // The screen can open while the last search is still being restored.
   if(context)setContext(context)
   if(raw){
     const pending:Input=JSON.parse(raw)
     remember(pending)
     if(pending.lookupOnly){
       lost(pending.turnId)
       await reconcile(pending,n)
       return
     }
     if(blocked||context?.expiresAt&&Date.parse(context.expiresAt)<=Date.now()){
       await reconcile(pending,n)
       return
     }
     if(!context&&online){
       try{
         const found=await session.request<Context>('contexts/'+pending.contextId)
         if(!current(n)||session.context)return
         if(found.id===pending.contextId&&!found.scope.stayId&&!found.scope.bookingId){
           session.context=context=found;setContext(found);sync(found)
         }
       }catch(error){
         if(!current(n))return
         if((error as Error).message!=='NOT_FOUND')throw error
         await reconcile(pending,n);return
       }
     }
     if(context?.id!==pending.contextId){
       try{
         const found=await session.request<Turn>('assistant/turns/'+pending.turnId)
         if(!current(n)||found.contextId!==pending.contextId||found.id!==pending.turnId)return
         await persist(undefined,pending)
         if(!current(n))return
         remember(undefined)
         say('Yêu cầu trước đã được nhận. Mở lại ngữ cảnh đó để xem lịch sử.')
         if(context)await history(context,n)
         return
       }catch(e){if((e as Error).message!=='NOT_FOUND')throw e}
       say('Có yêu cầu chưa xác nhận ở ngữ cảnh khác. Kiểm tra lịch sử trước khi tiếp tục.')
       return
     }
     edit(pending.text)
   }
   if(context&&online){
     if(context.expiresAt&&Date.parse(context.expiresAt)>Date.now()){
       try{
         const live=await session.request<Context>('contexts/'+context.id)
         if(!current(n)||session.context!==context||live.id!==context.id)return
         if(live.revision!==context.revision){setConflict(live);say('Nhu cầu đã thay đổi. Hãy kiểm tra bản trên máy chủ.')}
         else if(live.expiresAt!==context.expiresAt&&live.expiresAt){
           session.context=context=live;setContext(live)
         }
       }catch(e){
         if(!current(n)||(e as Error).message!=='NOT_FOUND')throw e
         deny(context.id)
         if(raw)await reconcile(JSON.parse(raw),n)
         return
       }
     }
     // Back from an older hotel: the conversation goes on with its own needs.
     if(borrowed()&&session.context===context&&!context.scope.bookingId){
       const back=await returnNeeds(context,()=>current(n)).catch(()=>undefined)
       if(!current(n))return
       if(back){context=back;setContext(back)}
     }
     await history(context,n)
     if(raw&&current(n)){
       const saved:Input=JSON.parse(raw)
       try{
         const row=await session.request<Turn>('assistant/turns/'+saved.turnId)
         if(!current(n)||session.context!==context||row.contextId!==context.id||row.id!==saved.turnId)return
         await persist(undefined,saved)
         if(current(n)){remember(undefined);edit('');list(rows=>rows.some(x=>x.id===row.id)?rows:[...rows,row])}
       }catch(e){if((e as Error).message!=='NOT_FOUND')throw e}
     }
   }
 }
 async function history(context:Context,n:number,before?:string){
   const page=await session.request<{items:Turn[],nextCursor:string|null}>('contexts/'+context.id+'/turns?limit=20'+(before?'&cursor='+before:''))
   if(!current(n)||session.context!==context)return
   if(!Array.isArray(page.items)||page.items.some(row=>!row?.id||row.contextId!==context.id||!row.state))throw new Error('INVALID_HISTORY')
   const rows=page.items.slice().reverse()
   if(!before){
     const last=session.privateCache.get('chat.recentPage') as FollowUp|undefined
     if(last&&Date.parse(last.page.expiresAt)<=Date.now())session.privateCache.delete('chat.recentPage')
     if(last?.contextId===context.id&&last.page.contextRevision===context.revision&&Date.parse(last.page.expiresAt)>Date.now()&&
        last.turnId===rows.at(-1)?.id)showPage(last)
     const seen=session.privateCache.get('chat.seenRevision.'+context.id)
     if(typeof seen==='number'&&context.revision>seen&&!rows.some(row=>row.displayV1?.ackRevision===context.revision))confirm('Đã cập nhật nhu cầu tìm phòng · '+meta(context.criteria))
     session.privateCache.set('chat.seenRevision.'+context.id,context.revision)
   }
   const inflight=rows.find(row=>row.state==='PROCESSING')
   if(inflight)session.privateCache.set('chat.workflow',inflight.id)
   failed(false)
   const recovered=rows.find(t=>t.id===retry?.turnId)
   if(recovered&&recovered.state!=='PROCESSING'){await persist();if(!current(n))return;remember(undefined);edit('')}
   list(old=>before?[...rows,...old]:rows);more(page.nextCursor)
 }
 useEffect(()=>{
   const check=()=>tick(Date.now())
   const sub=AppState.addEventListener('change',state=>{
     check()
     if(state==='active'&&online&&ctx?.expiresAt&&ctx===session.context&&!busy.current)void run(recover)
   })
   const timer=setInterval(check,5000)
   return ()=>{clearInterval(timer);sub.remove()}
 },[ctx,online])
 useEffect(()=>{
   mounted.current=true
   if(online)void run(async n=>{
     try{await recover(n)}catch(e){if(current(n))failed(true);throw e}
     finally{if(current(n))restore(false)}
   })
   else restore(false)
   return ()=>{mounted.current=false;epoch.current++}
 },[online])
 return {history,reconcile,recover}
}
