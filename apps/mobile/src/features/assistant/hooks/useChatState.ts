import React,{useEffect,useRef,useState} from 'react'
import {ScrollView} from 'react-native'
import {session} from '../../../core/session/native'
import type {Context} from '../../../core/session/session'
import {store} from '../../../data/store'
import type {RoomPick} from '../../../domain/catalog'
import type {Result} from '../../../domain/catalog'
import {validateDraft} from '../../../domain/criteria'
import type {Input,Turn} from '../turn'

export type AssistantProps={feedback:React.ReactNode,home:()=>void,quote:(id:string,rooms?:RoomPick[])=>void,booking:(id:string)=>void,online:boolean}
export type FollowUp={turnId:string,page:Result,contextId:string}
export type ChatState=ReturnType<typeof useChatState>
/** What the chat screen remembers, and the guards every reply must pass before it may change that. */
export function useChatState({feedback,home,quote,booking,online}:AssistantProps){
 const [historyError,failed]=useState(false)
 const [restoring,restore]=useState(true)
 const scroll=useRef<ScrollView>(null),follow=useRef(true),lastTop=useRef(0)
 const [refresh,showPage]=useState<FollowUp>()
 function setRefresh(value?:Omit<FollowUp,'contextId'>){
   const context=session.context
   const snapshot=value&&context?{...value,contextId:context.id}:undefined
   if(snapshot){
     session.privateCache.set('chat.recentPage',snapshot)
     // Keep the confirmed page on its own turn when the next result replaces refresh.
     // Historical rendering uses the same revision, expiry and latest-turn guards as reload.
     const {items,resultSetId,expiresAt,contextRevision}=snapshot.page
     list(rows=>rows.map(row=>{
       if(row.contextId!==snapshot.contextId||row.id!==snapshot.turnId||
         !row.displayV1||row.displayV1.ackRevision!==contextRevision||row.displayV1.result)return row
       return {...row,displayV1:{...row.displayV1,result:{items:items.slice(0,3),resultSetId,expiresAt}}}
     }))
   }
   showPage(snapshot)
 }
 const [ctx,setContext]=useState(session.context)
 const [text,edit]=useState(()=>session.assistantDraft??''),[turns,list]=useState<Turn[]>([]),[note,say]=useState('')
 const [conflict,setConflict]=useState<Context>()
 const [clock,tick]=useState(Date.now)
 useEffect(()=>{
   const latest=turns.at(-1)
   const patch=latest?.response?.proposedPatch
   if(!patch)return
   const until=Date.parse(patch.expiresAt??latest?.createdAt)+(patch.expiresAt?0:300000)
   if(!Number.isFinite(until)||until<=Date.now())return
   const timer=setTimeout(()=>tick(Date.now()),until-Date.now()+20)
   return ()=>clearTimeout(timer)
 },[turns])
 const [sheet,open]=useState('')
 const [missingTurn,lost]=useState('')
 const [pending,wait]=useState(false),[retry,remember]=useState<Input>(),[hidden,hide]=useState('')
 const [cursor,more]=useState<string|null>(null)
 const mounted=useRef(true),busy=useRef(false),epoch=useRef(0),generation=useRef(session.generation).current
 useEffect(()=>{if(session.generation===generation)session.assistantDraft=text},[text,generation])
 const principal=useRef(session.port?.uid?.()).current
 const current=(n:number)=>mounted.current&&(!principal||session.port?.uid?.()===principal)&&epoch.current===n&&session.generation===generation
 const [unavailable,deny]=useState('')
 const [receipt,confirm]=useState('')
 const onlineNow=useRef(online)
 onlineNow.current=online
 const registered=session.user?.kind==='REGISTERED'
 const timedOut=!!ctx?.expiresAt&&Date.parse(ctx.expiresAt)<=Math.max(clock,Date.now())
 const blocked=timedOut||unavailable===ctx?.id&&!!ctx
 const parent=useRef<string|undefined>(undefined)
 const [abandoned,abandon]=useState('')
 const active=turns.find(x=>x.state==='PROCESSING'&&x.id!==abandoned)
 async function run(work:(n:number)=>Promise<void>){
   if(busy.current)return
   if(!online){say('Bạn đang ngoại tuyến. Bản nháp chưa gửi.');return}
   busy.current=true;wait(true);say('')
   const n=epoch.current
   try{await work(n)}catch(e){
     if(current(n)&&ctx&&session.context===ctx&&(e as Error).message==='NOT_FOUND'){
       try{await session.request('contexts/'+ctx.id)}catch(error){if(current(n)&&ctx===session.context&&(error as Error).message==='NOT_FOUND')deny(ctx.id)}
     }
     if(current(n))say((e as Error).message==='RATE_LIMITED'?'Đã đến giới hạn. Hãy chờ trước khi gửi lại.':'Chưa thể hoàn tất. Kiểm tra kết nối và nhu cầu hiện tại.')
   }finally{busy.current=false;if(mounted.current)wait(false)}
 }
 const journalKey=(uid:string)=>'draft.'+uid+'.chatPending'
 const persist=async(input?:Input,expected=retry)=>{
   const uid=session.port?.uid?.()
   if(uid&&session.savePrivate)await session.savePrivate(uid,generation,journalKey(uid),input?JSON.stringify(input):null,input?undefined:expected?.turnId)
 }
 async function stop(){
   if(active)await session.request('assistant/turns/'+active.id,'DELETE')
 }
 const x=ctx?.criteria??validateDraft(store.getState().search.localDraft).criteria
 return {abandon,abandoned,active,blocked,booking,busy,clock,confirm,conflict,ctx,current,cursor,deny,edit,epoch,
   failed,feedback,follow,generation,hidden,hide,historyError,home,journalKey,lastTop,list,lost,missingTurn,more,
   mounted,note,online,onlineNow,open,parent,pending,persist,principal,quote,receipt,refresh,registered,remember,
   restore,restoring,retry,run,say,scroll,setConflict,setContext,setRefresh,sheet,showPage,stop,text,tick,timedOut,
   turns,x}
}
