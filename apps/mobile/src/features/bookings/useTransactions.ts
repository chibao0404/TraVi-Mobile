import {useEffect,useRef,useState} from 'react'
import {AppState,BackHandler} from 'react-native'
import {origin} from '../../core/server'
import {session} from '../../core/session/native'
import {Journal} from '../../data/booking-journal'
import {bookings,type Flow,type OpenFlow} from '../../data/bookings.api'
import {issueQuote} from '../../data/issue-quote'
import {selectedPage} from '../../data/selected-page'
import {browse} from '../../data/slices'
import {store} from '../../data/store'
import type {Booking,RequestIntent} from '../../domain/booking'
import type {Criteria} from '../../domain/criteria'
import {progress} from '../../domain/stay-progress'
import type {Stay} from '../../domain/stay'
import {errors} from './booking-text'

export type TransactionsProps={separate?:(criteria:Criteria)=>void,latest?:(id:string)=>void,previous?:string,search?:(soldOut?:boolean)=>void,kind:Flow|'list',id?:string,open:OpenFlow,back:()=>void}
export type TransactionsModel=ReturnType<typeof useTransactions>
/** Reads the reply that just arrived, so a confirmed booking never schedules one more read. */
const whilePending=(entry:{data?:unknown})=>
  (entry.data as {items?:{status?:string}[]}|undefined)?.items?.some(x=>x.status==='PENDING')?10000:0
/** Reads quotes and bookings, follows live changes, and sends each request at most once through the journal. */
export function useTransactions({kind,id,open,separate,latest,back,search=back,previous}:TransactionsProps){
  const [reviewed,setReviewed]=useState<Stay>()
  const [sheet,showSheet]=useState(false)
  const [journal]=useState(()=>new Journal(session))
  const [intent,setIntent]=useState<RequestIntent|null>()
  const [error,report]=useState('')
  const [rejected,reject]=useState('')
  const [refreshing,renew]=useState(false)
  const [sending,wait]=useState(false)
  const [cancel,ask]=useState<Booking>()
  const [active,focus]=useState(AppState.currentState!=='background')
  const locked=useRef(false),alive=useRef(true)
  const {uid,generation}=journal
  const skip=kind==='result'&&!id
  const {currentData:data,isError,error:failure,fulfilledTimeStamp,isFetching,refetch}=bookings.useRecordsQuery({kind,id,uid,generation},
    {skip,refetchOnMountOrArgChange:true,pollingInterval:active?whilePending:0})
  const prior=bookings.useRecordsQuery({kind:'quote',id:previous,uid,generation},{skip:!previous||kind!=='quote'}).currentData?.quote
  const valid=()=>alive.current&&generation===session.generation&&session.port.uid()===uid
  useEffect(()=>{
    alive.current=true
    const read=()=>void journal.read().then(x=>{if(valid())setIntent(x)}).catch(()=>report('Không thể đọc yêu cầu đã lưu.'))
    read()
    const listener=AppState.addEventListener('change',state=>{
      focus(state==='active')
      if(state==='active'){read();if(!skip)void refetch()}
    })
    return ()=>{alive.current=false;listener.remove()}
  },[])
  useEffect(()=>{
    if(!active||skip)return
    const {io}=require('socket.io-client') as typeof import('socket.io-client')
    const socket=io(origin,{
      forceNew:true,transports:['websocket'],auth:cb=>{void session.port.token(false).then(token=>{if(valid())cb({token})}).catch(()=>cb({}))}
    })
    const refresh=()=>{if(valid()&&!locked.current){if(kind==='quote'&&!rejected)report('');void refetch()}}
    socket.on('disconnect',reason=>{if(valid()&&!locked.current&&reason!=='io client disconnect')void refetch();if(reason==='io server disconnect'&&valid())socket.connect()})
    socket.on('connect',refresh)
    if(kind!=='quote')socket.on('booking.changed',refresh)
    return ()=>{socket.disconnect()}
  },[active,skip,kind,rejected])
  async function submit(next?:RequestIntent,replay=false){
    if(locked.current)return
    locked.current=true;wait(true);report('')
    try{
      if(next?.operation==='CREATE_BOOKING'&&!replay&&data?.quote?.stayId){
        const q=data.quote
        const latestStay=await session.request<Stay>('stays/'+q.stayId)
        if(!valid())return
        if(q.stayId!==latestStay.id||q.stayRevision!==latestStay.revision)throw Error('VERSION_STALE')
      }
      const reply=next?await journal.send(next,replay):await journal.lookup()
      if(!valid())return
      const resource=typeof reply==='string'?reply:reply.id
      setIntent(null);ask(undefined)
      if(next?.operation==='CREATE_QUOTE')return open('quote',resource)
      store.dispatch(bookings.util.invalidateTags(['Booking','Stay','Quote']))
      store.dispatch(browse.actions.change({dirty:true}))
      open((next??intent)?.operation==='CANCEL_BOOKING'?'booking':'result',resource)
    }catch(e){
      if(!valid())return
      const pending=await journal.read().catch(()=>undefined)
      if(!valid())return
      setIntent(pending)
      if(pending&&!skip)return open('result')
      if((e as Error).message==='ACTIVE_BOOKING_EXISTS')showSheet(true)
      if(pending===null&&next?.operation==='CREATE_BOOKING'&&errors[(e as Error).message])reject((e as Error).message)
      report(pending?'Chưa có kết quả chắc chắn. Bạn có thể kiểm tra lại.':errors[(e as Error).message]??'Chưa thể thực hiện. Kiểm tra kết nối rồi thử lại.')
      if(!skip)void refetch()
    }finally{locked.current=false;if(valid())wait(false)}
  }
  useEffect(()=>{
    if(!sending)return
    const reg=BackHandler.addEventListener('hardwareBackPress',()=>true)
    return ()=>reg.remove()
  },[sending])
  const offline=isError&&failure&&'code' in failure&&failure.code==='network'
  const quoted=data?.quote
  useEffect(()=>{
    if(!quoted?.stayId)return
    let live=true
    void session.request<Stay>('stays/'+quoted.stayId).then(stay=>{
      if(!live||!valid())return
      if(stay.id!==quoted.stayId||stay.revision!==quoted.stayRevision){reject('VERSION_STALE');return}
      setReviewed(stay)
    }).catch(()=>{if(live&&valid())report('Không thể kiểm tra kỳ lưu trú. Vui lòng tải lại.')})
    return ()=>{live=false}
  },[quoted,fulfilledTimeStamp])
  const row=data?.items[0],q=data?.quote
  // Stages follow the server's clock, also when the phone shows another time.
  const drift=data?.asOf&&fulfilledTimeStamp?Date.parse(data.asOf)-fulfilledTimeStamp:0,[now,tick]=useState(Date.now)
  const running=kind!=='quote'&&!!data?.items.some(x=>{const phase=progress(x,now+drift)?.phase;return phase&&phase!=='ENDED'})
  useEffect(()=>{
    if(!active||!running)return
    tick(Date.now())
    const timer=setInterval(()=>tick(Date.now()),60000)
    return ()=>clearInterval(timer)
  },[active,running,fulfilledTimeStamp])
  const stage=(booking:Booking)=>progress(booking,Math.max(now,fulfilledTimeStamp??0)+drift)
  const ended=kind==='booking'&&!!row&&stage(row)?.phase==='ENDED'
  const blocked=!!intent||intent===undefined||sending||isError||!active||refreshing
  async function requote(){
    if(!q||blocked||locked.current)return
    locked.current=true;renew(true);report('')
    try{
      const ctx=session.context
      if(!ctx||ctx.id!==q.contextId||ctx.revision!==q.contextRevision||ctx.scope.stayId!==q.stayId)throw Error('CONTEXT_STALE')
      // The server checks every room of a combo again. A combo is not in the list of single rooms.
      if(!q.rooms)await selectedPage(ctx,[q.roomId],valid)
      if(valid())await issueQuote(q.roomId,open,q,q.rooms?.map(({roomId,quantity})=>({roomId,quantity})))
    }catch(e){
      if(!valid())return
      const code=(e as Error).message
      const reason=code==='ROOM_NOT_IN_RESULTS'?'AVAILABILITY_CHANGED':code==='RESULT_SET_EXPIRED'?'CONTEXT_STALE':code
      if(reason==='ACTIVE_BOOKING_EXISTS')showSheet(true)
      if(errors[reason])reject(reason)
      else reject(rejected||'QUOTE_EXPIRED')
      report(errors[reason]??'Không thể lấy báo giá mới. Kiểm tra kết nối và thử lại.')
    }finally{locked.current=false;if(valid())renew(false)}
  }
  const renewable=['QUOTE_CHANGED','QUOTE_EXPIRED'].includes(rejected)
  return {ask,back,blocked,cancel,data,ended,error,fulfilledTimeStamp,intent,isError,isFetching,kind,latest,offline,
    open,prior,q,refetch,refreshing,reject,rejected,renewable,report,requote,reviewed,row,search,sending,separate,
    sheet,showSheet,skip,stage,submit,valid}
}
