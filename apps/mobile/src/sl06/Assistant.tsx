import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Cards,ForecastLine,Changes,Source,Welcome,meta,status,period} from './Presentation'
import React,{useEffect,useRef,useState} from 'react'
import {NativeModules,View,Text,ScrollView,TextInput,AppState,Image,Pressable,StyleSheet,useWindowDimensions} from 'react-native'
import {session} from '../sl01/native'
import {blankScope,validateDraft,type Context} from '../sl01/session'
import {store,search,browse,comparison,changeScope} from '../sl01/state'
import {vnd,localDate} from '../sl01/vi'
import {Action,c,s,catalogImage,attr,photos} from '../sl02/ui'
import {signature,type Room,type Result} from '../sl02/model'
import {selectedPage} from '../sl02/selectedPage'
import {Decision,formOf} from '../sl03/Scope'
import type {Stay} from '../sl03/Stays'
import type {Booking} from '../sl04/journal'
import {Sheet} from '../sl02/Sheet'
import {AppHeader} from '../sl01/Headers'
import {WeatherEntry} from '../sl05/Weather'

type Input={lookupOnly?:boolean,parentTurnId?:string,turnId:string,text:string,contextId:string,contextRevision:number,inputSource:'TEXT',analysisId:null,resultSetId:string|null}
type SlotSet={until:string,guests?:number,arrival?:string,departure?:string,needsDates?:boolean,
 amount?:number,unit?:'NIGHT'|'TOTAL',preferences?:string[]}
type DisplayV1={slots?:SlotSet,criteria:Context['criteria'],resume:boolean,guests?:number,ackRevision?:number,confirmedAt?:string,
 result?:Pick<Result,'items'|'resultSetId'|'expiresAt'>}
type Turn={displayV1?:DisplayV1,createdAt:string,id:string,userText:string,contextId:string,contextRevision:number,stage:string,state:string,response:any}
type Choice={label:string,detail:string,stay?:Stay,booking?:Booking}
type Props={feedback:React.ReactNode,home:()=>void,quote:(id:string)=>void,booking:(id:string)=>void,online:boolean}
const stages:Record<string,string>={RECEIVED:'Đã nhận yêu cầu',PLANNING:'Đang kiểm tra nhu cầu',RETRIEVING:'Đang tra cứu',COMPOSING:'Đang tổng hợp',VALIDATING:'Đang đối chiếu dữ liệu'}
const id=()=> 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,k=>(k==='x'?Math.floor(Math.random()*16):8+Math.floor(Math.random()*4)).toString(16))
const styles=StyleSheet.create({
 bubble:{alignSelf:'flex-end',maxWidth:'90%',backgroundColor:c.brandTint,borderRadius:18,padding:14},
 context:{padding:14,borderRadius:18,backgroundColor:c.surfaceSubtle,gap:5,minHeight:48},
 intro:{fontSize:20,fontWeight:'700',color:c.textPrimary},
 body:{fontSize:16,lineHeight:24,color:c.textPrimary},
 image:{width:80,height:78,borderRadius:12},
 line:{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'},
 send:{borderRadius:28,overflow:'hidden',minWidth:52,minHeight:52},
})
function sync(ctx:Context){
 store.dispatch(search.actions.edit(formOf(ctx.criteria)))
 store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
 store.dispatch(browse.actions.clear())
 store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}))
}
function CopyMessage({value,valid}:{value:string,valid:()=>boolean}){
 const [feedback,show]=useState('')
 useEffect(()=>{if(!feedback)return;const timer=setTimeout(()=>show(''),2000);return ()=>clearTimeout(timer)},[feedback])
 return <Pressable accessibilityRole="button" accessibilityLabel="Sao chép" style={{alignSelf:'flex-end',minWidth:48,alignItems:'center',minHeight:48,justifyContent:'center'}}
   onPress={async()=>{
     if(!valid())return
     try{
       const clipboard=NativeModules.Clipboard
       await clipboard.setString(value)
       if(valid())show((await clipboard.getString())===value?'Đã sao chép':'Không thể sao chép')
     }catch{if(valid())show('Không thể sao chép')}
   }}>
   <View style={{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}}>
     <Icon name="content-copy" size={20} color={c.brand}/>{!!feedback&&<Text accessibilityLiveRegion="polite" style={s.note}>{feedback}</Text>}
   </View>
 </Pressable>
}
export function Assistant({feedback,home,quote,booking,online}:Props){
 const {fontScale,height}=useWindowDimensions()
 const pin=fontScale<=1.25&&height>540
 const [historyError,failed]=useState(false)
 const [restoring,restore]=useState(true)
 const scroll=useRef<ScrollView>(null),follow=useRef(true)
 type FollowUp={turnId:string,page:Result,contextId:string}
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
 const [bookingLabel,setBooking]=useState(()=>ctx?.scope.bookingId?String(session.privateCache.get('chat.label.'+ctx.scope.bookingId)??''):'')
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
 const [sheet,open]=useState(''),[choices,options]=useState<Choice[]>([]),[choice,pick]=useState<Choice>()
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
 const [pages,setPages]=useState<Record<string,string|null>>({})
 const registered=session.user?.kind==='REGISTERED'
 const timedOut=!!ctx?.expiresAt&&Date.parse(ctx.expiresAt)<=Math.max(clock,Date.now())
 const blocked=timedOut||unavailable===ctx?.id&&!!ctx
 useEffect(()=>{
   const check=()=>tick(Date.now())
   const sub=AppState.addEventListener('change',state=>{
     check()
     if(state==='active'&&online&&ctx?.expiresAt&&ctx===session.context&&!busy.current)void run(recover)
   })
   const timer=setInterval(check,5000)
   return ()=>{clearInterval(timer);sub.remove()}
 },[ctx,online])
 type Clarification={row:Turn,base:Context,amount?:number,nightly?:number,unit?:string,resume:boolean,owner:typeof principal,gen:number}
 const [intent,bind]=useState<Clarification>()
 const [resolvedDates,saveDates]=useState<Context['criteria']>()
 const parent=useRef<string|undefined>(undefined)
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
 const [abandoned,abandon]=useState('')
 const active=turns.find(x=>x.state==='PROCESSING'&&x.id!==abandoned)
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
   mounted.current=true
   if(online)void run(async n=>{
     try{await recover(n)}catch(e){if(current(n))failed(true);throw e}
     finally{if(current(n))restore(false)}
   })
   else restore(false)
   return ()=>{mounted.current=false;epoch.current++}
 },[online])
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
       list(old=>old.map(x=>x.id===row.id?row:x))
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
 async function send(n:number,again?:Input,phrase=text,context=session.context){
   const criteria=validateDraft(store.getState().search.localDraft).criteria
   if(again?.lookupOnly)throw Error('obsolete')
   if(again&&again.contextId!==context?.id)throw Error('stale')
   if(conflict)throw Error('stale')
   if(context?.expiresAt&&Date.parse(context.expiresAt)<=Date.now()){tick(Date.now());return}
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
   if(next.criteria.checkIn&&next.criteria.checkOut&&(!row.displayV1||row.displayV1.resume||proposal.criteria.sort!==ctx.criteria.sort)){
     const page=await selectedPage(next,[],()=>current(n),row.displayV1?.resume?row.id:undefined)
     if(!current(n)||session.context!==next)return
     const key=signature(next.criteria)
     store.dispatch(comparison.actions.choose({ids:[],fingerprint:key,resultSetId:page.resultSetId}))
     store.dispatch(browse.actions.change({page:'results',result:page,contextId:next.id,dirty:false,key,ready:false,origin:'results'}))
     follow.current=true;setRefresh({turnId:row.id,page})
   }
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
 async function stop(){
   if(active)await session.request('assistant/turns/'+active.id,'DELETE')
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
 async function detail(roomId:string,n:number,review:boolean){
   if(blocked||!ctx||session.context!==ctx||ctx.scope.bookingId)throw Error('stale')
   const form=validateDraft(store.getState().search.localDraft).criteria
   if(!form||signature(form)!==signature(ctx.criteria))throw Error('stale')
   const page=await selectedPage(ctx,[roomId],()=>current(n))
   if(!current(n)||session.context!==ctx||ctx.expiresAt&&Date.parse(ctx.expiresAt)<=Date.now())return
   const key=signature(ctx.criteria)
   store.dispatch(comparison.actions.choose({ids:[],fingerprint:key,resultSetId:page.resultSetId}))
   store.dispatch(browse.actions.change({page:'room',key,roomId,contextId:ctx.id,result:page,dirty:false,ready:false,origin:'results'}))
   if(review)quote(roomId)
   else home()
 }
 const x=ctx?.criteria??validateDraft(store.getState().search.localDraft).criteria
 const header=<View style={{gap:10}}>
   <AppHeader/>
   <View style={s.row}>
    <Text accessibilityRole="header" style={[s.title,{flexShrink:1}]}>Trợ lý</Text>
    {!!turns.length&&<Action title="" icon="delete-outline" label="Xóa lịch sử" onPress={()=>open('erase')}/>}
   </View>
   {feedback}
   <Source choose={()=>void run(choose)} title={ctx?.scope.bookingId?bookingLabel||'Đặt phòng · Chỉ xem':session.origin?.label??'Nhu cầu đang tìm'}
     detail={meta(x)} extra={ctx?.scope.bookingId?'Theo ngày đã đặt · Chỉ xem':x?.budgetTotalVnd?vnd(x.budgetTotalVnd)+' toàn kỳ':'Chưa đặt ngân sách'}/>
 </View>
 return <View style={{flex:1}}>
  {pin&&<View style={{paddingHorizontal:16,paddingTop:12}}>{header}</View>}
  <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:14}}
   onScrollBeginDrag={()=>{follow.current=false}} onContentSizeChange={()=>{if(follow.current&&turns.length)requestAnimationFrame(()=>{if(follow.current)scroll.current?.scrollToEnd({animated:false})})}}>
   {!pin&&header}
   {blocked&&<View style={s.panel}>
     <Text style={s.name}>{timedOut?'Ngữ cảnh đã hết hạn':'Ngữ cảnh không còn khả dụng'}</Text>
     <Text style={s.note}>{meta(x)} · Tin nhắn cũ chỉ để tham khảo.</Text>
     <Action solid title="Bắt đầu lại" disabled={pending||!!retry} onPress={()=>void run(async n=>{
       if(!ctx)return
       if(ctx.scope.stayId||ctx.scope.bookingId){await choose(n);return}
       if(!validateDraft(formOf(ctx.criteria)).criteria){home();return}
       await switchTo(n,{detail:'',label:'Nhu cầu đang tìm'})
     })}/>
     <Action outline title="Đổi ngữ cảnh" onPress={()=>void run(choose)}/>
   </View>}
   {restoring&&<Text style={s.note}>Đang mở hội thoại…</Text>}
   {!blocked&&conflict&&<View style={s.panel}>
     <Text style={s.label}>Bản trên máy chủ</Text>
     <Text style={s.note}>{meta(conflict.criteria)} · {conflict.criteria.budgetTotalVnd?vnd(conflict.criteria.budgetTotalVnd):'Chưa có ngân sách'}</Text>
     <Action title="Dùng bản trên máy chủ" onPress={()=>{if(ctx!==session.context||!current(epoch.current))return;session.context=conflict;setContext(conflict);sync(conflict);setConflict(undefined);say('Đã đồng bộ nhu cầu.')}}/>
   </View>}
   {historyError&&<Action title="Tải lại lịch sử" outline onPress={()=>void run(recover)}/>}
   {!!cursor&&ctx&&<Action title="Xem tin trước" onPress={()=>void run(n=>history(ctx,n,cursor))}/>}
   {!blocked&&!restoring&&!historyError&&!turns.length&&!retry&&<Welcome booked={!!ctx?.scope.bookingId} fill={edit}/>}
   {turns.map(row=>{
     const snapshot=row.displayV1
     const previous=snapshot?.result
     const recorded=snapshot?.ackRevision!=null
     const displayCriteria=snapshot?.criteria
     const slots=snapshot?.slots
     const facts=recorded&&displayCriteria?[
       snapshot.ackRevision===row.contextRevision?'Đã xác nhận, giữ nguyên':'Đã cập nhật nhu cầu',
       meta(displayCriteria),slots?.amount&&slots.unit==='NIGHT'?vnd(slots.amount)+' mỗi đêm (trung bình)':'',displayCriteria.checkIn&&displayCriteria.checkOut?
        (Date.parse(displayCriteria.checkOut)-Date.parse(displayCriteria.checkIn))/86400000+' đêm':'',
       displayCriteria.budgetTotalVnd?vnd(displayCriteria.budgetTotalVnd)+' toàn kỳ':'Chưa giới hạn'
     ].filter(Boolean).join(' · '):''
     const updated=previous?{...previous,contextRevision:snapshot?.ackRevision}:refresh&&refresh.contextId===ctx?.id&&refresh.turnId===row.id&&ctx?.revision===refresh.page.contextRevision?refresh.page:null
     const r=updated?{...row.response,summary:updated.items.length?'Kết quả theo nhu cầu vừa xác nhận.':'Chưa có phòng phù hợp với nhu cầu này.',roomCards:updated.items.slice(0,3),proposedPatch:null}:row.response
     const permits=(type:string,id:string)=>r?.actions?.some((action:{type:string,resourceId:string})=>action.type===type&&action.resourceId===id)
     const p=r?.proposedPatch
     const expired=p&&(Date.parse(p.expiresAt??row.createdAt)+(!p.expiresAt?300000:0)<=Math.max(clock,Date.now())||p.appliedRevision!=null)
     const validUntil=updated?Date.parse(updated.expiresAt):r?.resultSetId?Date.parse(row.createdAt)+300000:Infinity
     const fresh=validUntil>Math.max(clock,Date.now())&&!blocked&&!conflict&&ctx===session.context&&ctx?.id===row.contextId&&(updated?ctx?.revision===updated.contextRevision:!recorded&&ctx?.revision===row.contextRevision)&&row===turns.at(-1)
     const oldLabel=validUntil<=Math.max(clock,Date.now())?'Kết quả đã cũ · Chỉ tham khảo':ctx&&(snapshot?.ackRevision??row.contextRevision)!==ctx.revision?'Phản hồi theo tiêu chí cũ':'Phản hồi trước đó'
     const ackText=facts||(updated?receipt:'')
     const copyText=r?[!fresh&&oldLabel,!recorded&&displayCriteria&&r.roomCards.length>0&&meta(displayCriteria),updated&&row.response.summary,ackText,r.summary,
       ...r.roomCards.map((card:Result['items'][number])=>[card.room.name,card.hotelName,card.price&&vnd(card.price.totalVnd)].filter(Boolean).join(' · ')),
       r.roomCards.length>0&&'Giá tham khảo toàn kỳ · Chưa giữ phòng · Danh mục phòng mô phỏng',
       ...r.evidence.filter((item:any)=>item.kind==='WEATHER').map((item:any)=>item.excerpt),
       ...(r.warnings??[])
     ].filter(Boolean).join('\n'):''
     return <View key={row.id} style={{gap:10}}>
       <Text style={[styles.body,styles.bubble]}>{row.userText}</Text>
       <CopyMessage value={row.userText} valid={()=>current(epoch.current)&&ctx===session.context}/>
       {row.state==='PROCESSING'&&row.id===abandoned?<Text style={s.note}>Đã ngừng kiểm tra. Chưa xác minh kết quả.</Text>:row.state==='PROCESSING'?<View style={s.row}><Text accessibilityLiveRegion="polite" style={s.note}>{stages[row.stage]}</Text>
         <Action title="Dừng" outline disabled={pending} onPress={()=>void run(async n=>{await stop();if(ctx)await history(ctx,n)})}/></View>:
         !r?<Text style={s.note}>{row.state==='CANCELLED'?'Đã dừng.':row.state==='STALE'?'Nhu cầu đã thay đổi.':'Chưa có kết quả. Bạn thử lại nhé.'}</Text>:
         <>
           <View style={styles.line}><View style={{borderRadius:14,backgroundColor:c.brand,padding:5}}><Icon name="creation-outline" color={c.canvas} size={15}/></View><Text style={s.label}>TraVi</Text></View>
           {updated&&<Text style={s.note}>{row.response.summary}</Text>}
           {!!ackText&&<Text style={s.label}>{ackText}</Text>}
           <Text style={styles.body}>{r.summary}</Text>
           {!!r.summary&&<CopyMessage value={copyText} valid={()=>current(epoch.current)&&ctx===session.context}/>}
           {!fresh&&<Text style={s.note}>{oldLabel}</Text>}
           {!fresh&&!recorded&&!!displayCriteria&&r.roomCards.length>0&&<Text style={s.note}>{meta(displayCriteria)}</Text>}
           {!blocked&&validUntil<=Math.max(clock,Date.now())&&row===turns.at(-1)&&<Action outline title="Kết quả đã cũ · Tìm lại" onPress={home}/>}
           {expired&&fresh&&<Text style={s.note}>Đề xuất không còn hiệu lực. Hãy kiểm tra lại nhu cầu.</Text>}
           {p&&!expired&&fresh&&hidden!==row.id&&<View style={s.panel}>
             <Text style={s.label}>Cập nhật nhu cầu</Text>
             {x&&<Changes a={x} b={p.criteria}/>}
             <Action solid disabled={pending} title="Áp dụng thay đổi" onPress={()=>void run(n=>apply(row,n))}/>
             <Action title="Chỉnh sửa" onPress={()=>{bind(undefined);open(x?.checkIn!==p.criteria.checkIn||x?.checkOut!==p.criteria.checkOut?'dates':'people')}}/><Action title="Hủy" disabled={pending} onPress={()=>void run(async n=>{
               await session.request('assistant/turns/'+row.id,'DELETE')
               if(current(n)){hide(row.id);if(ctx)await history(ctx,n)}
             })}/>
           </View>}
           <Cards cards={r.roomCards} response={r} question={row.userText}
             can={(type,id)=>fresh&&!ctx?.scope.bookingId&&(!!updated||permits(type,id))}
             go={(id,review)=>void run(n=>detail(id,n,review))} dates={displayCriteria?meta(displayCriteria):ctx?.revision===row.contextRevision?meta(x):'Giá ghi nhận theo tiêu chí trước đó'}/>
           {r.evidence.map((e:any)=>e.kind==='WEATHER'?<View key={e.id} style={s.panel}>
             <Text style={s.label}>Khả năng mưa theo ngày</Text>
             {e.excerpt.split('\n').map((line:string)=><ForecastLine key={line} line={line}/>)}
             <Text style={s.note}>{r.warnings.join(' · ')} · {new Date(e.observedAt).toLocaleString('vi-VN')}</Text>
             {fresh&&x&&ctx&&permits("VIEW_WEATHER",x.locationId)&&<WeatherEntry context="Theo nhu cầu đang hỏi" origin={{kind:'public',id:ctx.id,version:ctx.revision,locationId:x.locationId,checkIn:x.checkIn,checkOut:x.checkOut}}/>}
           </View>:e.kind==='BOOKING'&&fresh&&ctx?.scope.bookingId===e.resourceId&&permits('OPEN_BOOKING',e.resourceId)?<Action key={e.id} title="Chi tiết đặt phòng" outline onPress={()=>booking(e.resourceId)}/>:null)}
           {fresh&&!updated&&r.status==='NEEDS_INPUT'&&(!!ctx?.scope.bookingId||/sửa kỳ đã lưu/.test(r.summary))&&<Action title="Đổi ngữ cảnh" outline onPress={()=>void run(choose)}/>}
           {fresh&&!updated&&r.status==='NEEDS_INPUT'&&!ctx?.scope.bookingId&&!/sửa kỳ đã lưu/.test(r.summary)&&!session.privateCache.has('used.'+row.id)&&<View style={s.panel}>
            {(ctx?.scope.stayId||session.origin)?<Action title="Đổi ngữ cảnh" outline onPress={()=>void run(choose)}/>:
             !eligible(row)?<Action title="Kiểm tra lại ở Tìm phòng" outline onPress={home}/>:
             slots?<Action title={slots.needsDates?'Chọn ngày lưu trú':slots.amount&&!slots.unit?'Chọn cách tính ngân sách':'Kiểm tra nhu cầu'} outline onPress={()=>reviewSlots(row)}/>:<>
              {/ngày|lịch/i.test(r.summary)&&<Action title="Chọn ngày lưu trú" icon="calendar-month-outline" outline onPress={()=>{
                const a=r.actions.find((item:any)=>item.resourceId===row.id&&item.type==='EDIT_SEARCH'&&item.label.endsWith('VND/đêm'))
                clarify(row,'dates',undefined,a?Number(a.label.split(' · ')[1].split(' ')[0]):undefined)
              }}/>}
              {!/ngày|lịch/i.test(r.summary)&&r.actions.filter((item:any)=>item.resourceId===row.id&&item.type==='EDIT_SEARCH'&&item.label.includes(' VND')).map((item:any)=>{
                const value=Number(item.label.match(/(\d+) VND/)?.[1])
                const per=item.label.endsWith('/đêm')
                return <Action key={item.label} outline title={item.label.split(' · ')[0]} onPress={()=>clarify(row,per?'dates':'amount',per?undefined:value,per?value:undefined,item.label.split(' · ')[0])}/>
              })}
              {/ngân sách|triệu|mỗi đêm|khách/i.test(r.summary)&&<Action outline title="Khách và ngân sách" onPress={()=>clarify(row,'people')}/>}
             </>}
            {!/ngày|lịch|ngân sách|mỗi đêm|khách/i.test(r.summary)&&<Action title={/đặt phòng cần xem/i.test(r.summary)?'Đổi ngữ cảnh':'Chọn phòng ở Tìm phòng'} outline onPress={()=>/đặt phòng cần xem/i.test(r.summary)?void run(choose):home()}/>}
           </View>}
           {fresh&&r.status==='DEGRADED'&&<View style={[s.panel,{backgroundColor:c.warningTint}]}><Text style={s.label}>Chưa có kết quả mới</Text><Text style={s.note}>Nhu cầu của bạn vẫn được giữ nguyên.</Text><Action title="Về tìm phòng" outline onPress={home}/></View>}
         </>}
     </View>
   })}
   {!!receipt&&!blocked&&!refresh&&<Text style={s.note} accessibilityLiveRegion="polite">{receipt}</Text>}

   {note.startsWith('Đã xác nhận.')&&<Action title="Tìm phòng" outline onPress={home}/>}
   {note.startsWith('Chưa xác minh')&&<Action title="Về tìm phòng" outline onPress={home}/>}
   </ScrollView>
   <View style={s.dock}>
   {!online&&!note&&<Text style={s.note}>Bạn đang ngoại tuyến. Không tự gửi lại tin nhắn.</Text>}
   {blocked&&!!turns.length&&<Action title={timedOut?'Ngữ cảnh đã hết hạn · Khôi phục':'Ngữ cảnh không còn khả dụng · Khôi phục'} outline onPress={()=>{follow.current=false;scroll.current?.scrollTo({y:0})}}/>}
   {retry&&(blocked||!ctx||missingTurn===retry.turnId)&&<ScrollView style={{maxHeight:235}} contentContainerStyle={{gap:4}}>
     <Text style={s.note} accessibilityLiveRegion="polite">{note||'Chưa xác minh được yêu cầu trước. Không tự gửi lại.'}</Text>
     <Action title="Kiểm tra kết quả" outline disabled={pending} onPress={()=>void run(n=>reconcile(retry,n))}/>
     <Text style={s.note}>Ngừng kiểm tra không hủy yêu cầu đã gửi. Kết quả có thể chưa xác định.</Text>
     {(retry.lookupOnly?[false]:[true,false]).map(keep=><Action key={String(keep)} title={retry.lookupOnly?'Ngừng kiểm tra yêu cầu':keep?'Bỏ yêu cầu và giữ bản nháp':'Bỏ yêu cầu và xóa bản nháp'} disabled={pending||!!active&&(!blocked||active.id!==retry.turnId)} onPress={()=>void run(async n=>{
       if(!current(n)||session.context!==ctx)return
       await persist(undefined,retry)
       if(!current(n)||session.context!==ctx)return
       epoch.current++
       abandon(retry.turnId)
       if(session.privateCache.get('chat.workflow')===retry.turnId)session.privateCache.delete('chat.workflow')
       remember(undefined);if(!retry.lookupOnly)edit(keep?retry.text:'');say('Đã ngừng kiểm tra. Yêu cầu cũ có thể đã được xử lý.')
     })}/>)}
   </ScrollView>}
   {!!note&&(!blocked||!retry)&&<Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text>}
   <View style={styles.line}>
     <TextInput accessibilityLabel="Nhập yêu cầu" editable={!blocked&&!retry&&!pending} multiline maxLength={2000} value={text} onChangeText={edit}
       placeholder="Nhập yêu cầu của bạn…" placeholderTextColor={c.textSecondary} style={[s.input,{flex:1,maxHeight:144,borderRadius:24,color:c.textPrimary}]}/>
     <View style={styles.send}><Action solid icon="arrow-up" label="Gửi" title="" disabled={blocked||pending||!!active||!text.trim()||!!retry} onPress={()=>void run(n=>send(n))}/></View>
   </View>
   {retry&&ctx&&missingTurn!==retry.turnId&&!blocked&&!active&&<Action outline title={retry.contextId===ctx?.id?'Kiểm tra lại yêu cầu đã gửi':'Mở lại ngữ cảnh trước'} onPress={()=>void run(n=>retry.contextId===ctx?.id?send(n,retry):locatePending(n))}/>}
   </View>
   {sheet==='unit'&&intent&&resolvedDates&&<Decision title="Tính ngân sách thế nào?" close={()=>open('')}>
     <Text style={styles.body}>{meta(resolvedDates)} · {vnd(intent.row.displayV1!.slots!.amount!)}</Text>
     <Action outline title="Mỗi đêm" onPress={()=>reviewSlots(intent.row,resolvedDates,'NIGHT')}/>
     <Action outline title="Toàn kỳ" onPress={()=>reviewSlots(intent.row,resolvedDates,'TOTAL')}/>
   </Decision>}
   {sheet==='review'&&intent&&resolvedDates&&<Decision title="Xác nhận nhu cầu" close={()=>open('')}>
     <Text style={styles.body}>{meta(resolvedDates)}</Text>
     <Text style={s.note}>{intent.unit==='NIGHT'?vnd(intent.row.displayV1!.slots!.amount!)+' trung bình mỗi đêm × ':''}
       {(Date.parse(resolvedDates.checkOut!)-Date.parse(resolvedDates.checkIn!))/86400000} đêm · {resolvedDates.budgetTotalVnd?vnd(resolvedDates.budgetTotalVnd)+' toàn kỳ':'Chưa giới hạn ngân sách'}</Text>
     {!!intent.row.displayV1?.slots?.preferences?.length&&<Text style={s.note}>Ưu tiên {intent.row.displayV1.slots.preferences.map(a=>a==='wifi'?'Wi-Fi':'bàn làm việc').join(', ')}</Text>}
     <Action solid title={intent.resume?"Xác nhận và tiếp tục":"Xác nhận thay đổi"} disabled={pending} onPress={()=>{open('');void run(n=>complete(n,resolvedDates,intent))}}/>
   </Decision>}
   {sheet==='amount'&&intent&&<Decision title="Xác nhận ngân sách" close={()=>open('')}>
     <Text style={styles.body}>{meta(resolvedDates??intent.base.criteria)}</Text>
     {intent.unit==='Mỗi đêm'&&<Text style={s.note}>Mức trung bình mỗi đêm × {(Date.parse((resolvedDates??intent.base.criteria).checkOut!)-Date.parse((resolvedDates??intent.base.criteria).checkIn!))/86400000} đêm. Giá từng đêm có thể khác nhau.</Text>}
     <Text style={s.label}>{intent.base.criteria.budgetTotalVnd?vnd(intent.base.criteria.budgetTotalVnd):'Chưa giới hạn'} → {vnd(intent.amount!)} toàn kỳ</Text>
     <Action solid title={intent.resume?'Xác nhận và tiếp tục':'Xác nhận ngân sách'} onPress={()=>{
       const next={...(resolvedDates??intent.base.criteria),budgetTotalVnd:intent.amount!}
       if(intent.resume&&!next.guests){saveDates(next);bind({...intent,amount:undefined,nightly:undefined});open('people');return}
       open('');void run(n=>complete(n,next,intent))
     }}/>
   </Decision>}
   {(sheet==='dates'||sheet==='people')&&<Sheet kind={sheet} continueSearch={!!intent?.resume&&!intent.row.displayV1?.slots} value={intent&&resolvedDates?formOf(resolvedDates):store.getState().search.localDraft} close={()=>{bind(undefined);open('')}}
    apply={form=>{open('');void run(async n=>{
      const next=validateDraft(form).criteria
      if(!next||ctx?.scope.bookingId||ctx?.scope.stayId||blocked)throw Error('fields')
      if(intent){
        if(intent.row.displayV1?.slots){reviewSlots(intent.row,next);return}
        if(intent.nightly){
          const nights=(Date.parse(next.checkOut!)-Date.parse(next.checkIn!))/86400000
          const amount=nights*intent.nightly
          if(!Number.isSafeInteger(amount)||amount<=0||amount>2147483647)throw Error('amount')
          saveDates(next);bind({...intent,amount,unit:'Mỗi đêm'});open('amount');return
        }
        if(intent.amount&&sheet==='dates'){saveDates(next);open('amount');return}
        if(intent.resume&&!next.guests){
          if(sheet==='people'){say('Hãy chọn số khách để tiếp tục.');return}
          saveDates(next);open('people');return
        }
        if(intent.resume&&(!next.checkIn||!next.checkOut)){saveDates(next);open('dates');return}
        await complete(n,next,intent);return
      }
      await session.sync(next)
      if(!current(n)||!session.context)return
      sync(session.context);setContext(session.context);say('Đã xác nhận nhu cầu. Bạn có thể tiếp tục hỏi.')
    })}}/>}
   {sheet==='scope'&&<Decision title="Đổi ngữ cảnh" busy={pending} close={()=>open('')} footer={
     <Action solid title="Xác nhận ngữ cảnh" disabled={!choice||pending} onPress={()=>choice&&void run(n=>switchTo(n,choice))}/>}>
     <Text style={s.note}>Chọn thông tin mà trợ lý sẽ sử dụng.</Text>
     {(['current','stays','bookings'] as const).map(kind=>{
       if(kind!=='current'&&!registered)return null
       const items=choices.filter(item=>(item.booking?'bookings':item.stay?'stays':'current')===kind)
       const token=pages[kind]
       return <View key={kind} style={{gap:8}}>
         {kind!=='current'&&<Text style={s.name}>{kind==='stays'?'Kỳ lưu trú đã lưu':'Đơn đặt phòng'}</Text>}
         {items.map(item=><Source key={item.stay?.id??item.booking?.id??'current'} title={item.label} detail={item.detail}
           extra={item.booking?period(item.booking.criteria):undefined} confirmed={item.booking?.status==='CONFIRMED'} selected={choice===item} choose={()=>{if(!pending)pick(item)}}/>)}
         {!items.length&&token===null&&<Text style={s.note}>Chưa có dữ liệu</Text>}
         {kind!=='current'&&!!token&&<Action outline disabled={pending} title={token.startsWith('!')?'Chưa tải được · Thử lại':'Xem thêm'} onPress={()=>void run(n=>loadGroup(n,kind,token.replace(/^!/,'')||null,choices.slice()))}/>}
       </View>
     })}
     {!!note&&<Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text>}
     {pending&&<Text style={s.note}>Đang cập nhật…</Text>}
   </Decision>}
   {sheet==='erase'&&<Decision title="Xóa lịch sử trò chuyện?" busy={pending} close={()=>open('')}>
    <Text style={s.note}>Kỳ lưu trú và đặt phòng vẫn được giữ nguyên.</Text>
    <Action title="Xóa lịch sử" solid disabled={pending} onPress={()=>void run(async n=>{
      if(ctx)await session.request('contexts/'+ctx.id+'/history','DELETE')
      if(current(n)){if(!retry||retry.contextId===ctx?.id)await persist();if(!current(n))return;epoch.current++;list([]);more(null);open('');confirm('');setRefresh(undefined);if(retry?.contextId===ctx?.id){remember(undefined);edit('')};session.privateCache.delete('chat.workflow');session.privateCache.delete('chat.recentPage')}
    })}/>
   </Decision>}
 </View>
}
