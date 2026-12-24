import {fixturePort} from '../sl01/native'
import {WeatherEntry} from '../sl05/Weather'
import {ActiveBooking} from '../sl03/Scope'
import type {Stay} from '../sl03/Stays'
import type {Criteria} from '../sl01/session'
import {selectedPage} from '../sl02/selectedPage'
import {issueQuote} from './data'
import React,{useEffect,useState,useRef} from 'react'
import {AppState,BackHandler,Modal,Platform,Pressable,Text,View} from 'react-native'
import {session} from '../sl01/native'
import {StackHeader} from '../sl01/Headers'
import {store,browse} from '../sl01/state'
import {vnd,localDate,t} from '../sl01/vi'
import {Action,c,s,catalogImage,dates} from '../sl02/ui'
import type {Room} from '../sl02/model'
import {SavedRoomItem,ConfirmDialog} from '../sl03/StayUI'
import {Journal,requestId,type Booking,type Quote,type RequestIntent} from './journal'
import {bookings,type Flow,type OpenFlow} from './data'

const status={PENDING:'Chờ xác nhận',CONFIRMED:'Đã xác nhận',REJECTED:'Bị từ chối',CANCELLED:'Đã hủy'}
const errors:Record<string,string>={
  QUOTE_EXPIRED:'Báo giá đã hết hạn.',QUOTE_CHANGED:'Giá hoặc chính sách đã thay đổi.',
  QUOTE_USED:'Báo giá đã được sử dụng.',AVAILABILITY_CHANGED:'Phòng không còn trống cho toàn bộ kỳ này.',
  ACTIVE_BOOKING_EXISTS:'Kỳ này đã có đặt phòng đang hoạt động.',
  VERSION_STALE:'Dữ liệu đã thay đổi. Hãy kiểm tra phiên bản mới.',CONTEXT_STALE:'Nhu cầu đã thay đổi.',
  CANCEL_NOT_ALLOWED:'Không thể hủy theo chính sách hiện tại.',NOT_FOUND:'Không tìm thấy dữ liệu của bạn.'
}
function Summary({row,compact=false,retry=0}:{retry?:number,row:Booking|Quote,compact?:boolean}){
  const [room,set]=useState<{name:string,hotel:string,imageId?:string,capacity:number}>()
  useEffect(()=>{
    if(room)return
    let active=true
    void (async()=>{
      const r=await session.request<Room>('rooms/'+row.roomId)
      const h=await session.request<{id:string,name:string}>('hotels/'+r.hotelId)
      if(active&&r.id===row.roomId&&h.id===r.hotelId)set({name:r.name,hotel:h.name,imageId:catalogImage(r)?.id,capacity:r.capacity})
    })().catch(()=>{})
    return ()=>{active=false}
  },[row.roomId,retry])
  const {criteria:x,price}=row
  return <>
    <View style={compact?{gap:6}:s.panel}>
      <SavedRoomItem id={row.roomId} room={room??'Phòng '+row.roomId.slice(0,8)}/>
      <Text style={s.label}>{dates(x.checkIn!,x.checkOut!)}</Text>
      <Text style={s.note}>{price.nights.length} đêm · 1 phòng · {x.guests} khách{room?' · Tối đa '+room.capacity:''}</Text>
      {row.stayId&&<Text style={s.note}>Liên kết với kỳ đã lưu</Text>}
      {compact&&<Text style={s.price}>{vnd(price.totalVnd)}</Text>}
    </View>
    {!compact&&<>
      <View style={s.panel}>
        <Text style={s.name}>Chi tiết giá</Text>
        {price.nights.map(n=><View style={s.line} key={n.date}>
          <View style={s.row}><Text style={s.label}>Đêm {localDate(n.date)}</Text><Text style={s.label}>{vnd(n.totalVnd)}</Text></View>
          <Text style={s.note}>Giá phòng {vnd(n.baseVnd)} · Thuế {vnd(n.taxVnd)} · Phí {vnd(n.feeVnd)}</Text>
        </View>)}
        <View style={s.row}><Text style={s.name}>Tổng cộng</Text><Text style={s.price}>{vnd(price.totalVnd)}</Text></View>
        <Text style={s.note}>Đã gồm thuế và phí cho toàn bộ kỳ</Text>
      </View>
      <View style={s.panel}><Text style={s.name}>Chính sách hủy</Text><Text style={s.note}>{row.policy.summary}</Text></View>
    </>}
  </>
}
function Consent({quote:q,offset,send,blocked,back,retry}:{retry?:number,quote:Quote,offset:number,send:()=>void,blocked:boolean,back:()=>void}){
  const [accepted,accept]=useState(false)
  const [now,tick]=useState(Date.now)
  useEffect(()=>{const t=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(t)},[])
  const left=Math.max(0,Math.ceil((Date.parse(q.expiresAt)-now-offset)/1000))
  return <>
    <Summary row={q} retry={retry}/>
    <View style={{backgroundColor:c.brandTint,padding:14,borderRadius:16,gap:6}}>
      <Text style={left>60?s.label:s.bad}>{left?'Báo giá còn '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Báo giá đã hết hạn'}</Text>
      <Text style={s.note}>Báo giá chưa giữ phòng. Đây là bản mô phỏng, không thu tiền.</Text>
    </View>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted,disabled:blocked||!left}} disabled={blocked||!left}
      onPress={()=>accept(!accepted)} style={[s.row,{minHeight:48,flexWrap:'nowrap'}]}>
      <View style={{borderWidth:2,borderColor:c.brand,borderRadius:6,width:26,height:26,alignItems:'center',justifyContent:'center',backgroundColor:accepted?c.brand:c.canvas}}>
        <Text allowFontScaling={false} style={{color:c.canvas,fontWeight:'bold'}}>✓</Text>
      </View>
      <Text style={[s.label,{flex:1}]}>Tôi đồng ý với giá và chính sách hủy trên.</Text>
    </Pressable>
    <Action solid disabled={!accepted||blocked||!left} title="Xác nhận đặt phòng" onPress={send}/>
    {!left&&<Action outline title="Lấy báo giá mới" disabled={blocked} onPress={back}/>}
  </>
}
export function RecoveryCard({open}:{open:OpenFlow}){
  const [pending,set]=useState(false)
  useEffect(()=>{let active=true
    void new Journal(session).read().then(v=>{if(active)set(!!v)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  return pending?<View style={s.panel}><Text style={s.name}>Chưa rõ kết quả yêu cầu</Text>
    <Action outline title="Kiểm tra yêu cầu" onPress={()=>open('result')}/></View>:null
}
export function BookingCard({item,retry,open}:{item:Booking,retry?:number,open:OpenFlow}){
  const tone={PENDING:c.warning,CONFIRMED:c.success,CANCELLED:c.textSecondary,REJECTED:c.danger}
  return <View style={s.panel}>
    <Text style={[s.label,{color:tone[item.status]}]} accessibilityLiveRegion="polite">{status[item.status]} · #{item.id.slice(0,8).toUpperCase()}</Text>
    <Summary row={item} compact retry={retry}/>
    <Text style={s.note}>Cập nhật {new Date(item.updatedAt).toLocaleString('vi-VN')}</Text>
    <Action outline title="Xem chi tiết" onPress={()=>open('booking',item.id)}/>
  </View>
}
type Props={separate?:(criteria:Criteria)=>void,latest?:(id:string)=>void,previous?:string,search?:(soldOut?:boolean)=>void,kind:Flow|'list',id?:string,open:OpenFlow,back:()=>void}
export function Transactions({kind,id,open,separate,latest,back,search=back,previous}:Props){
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
  const [poll,setPoll]=useState(false)
  const locked=useRef(false),alive=useRef(true)
  const {uid,generation}=journal
  const skip=kind==='result'&&!id
  const {currentData:data,isError,error:failure,fulfilledTimeStamp,isFetching,refetch}=bookings.useRecordsQuery({kind,id,uid,generation},
    {skip,refetchOnMountOrArgChange:true,pollingInterval:active&&poll?10000:0})
  const prior=bookings.useRecordsQuery({kind:'quote',id:previous,uid,generation},{skip:!previous||kind!=='quote'}).currentData?.quote
  useEffect(()=>{setPoll(!!data?.items.some(x=>x.status==='PENDING'))},[data])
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
    const socket=io('http://'+(Platform.OS==='android'?'10.0.2.2':'127.0.0.1')+':'+fixturePort,{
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
  if(isError&&!offline)return <View style={s.panel}>
    <Text style={s.bad}>Không thể mở dữ liệu này. Kiểm tra tài khoản và quyền truy cập.</Text>
    <Action outline title="Tải lại" onPress={refetch}/>
    <Action title="Quay lại" onPress={back}/>
  </View>
  const row=data?.items[0],q=data?.quote
  const ended=kind==='booking'&&row?.status==='CONFIRMED'&&!!row.criteria.checkOut&&
    new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(data?.asOf??Date.now()))>=row.criteria.checkOut
  const blocked=!!intent||intent===undefined||sending||isError||!active||refreshing
  async function requote(){
    if(!q||blocked||locked.current)return
    locked.current=true;renew(true);report('')
    try{
      const ctx=session.context
      if(!ctx||ctx.id!==q.contextId||ctx.revision!==q.contextRevision||ctx.scope.stayId!==q.stayId)throw Error('CONTEXT_STALE')
      await selectedPage(ctx,[q.roomId],valid)
      if(valid())await issueQuote(q.roomId,open,q)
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
  if(kind==='quote'&&rejected)return <View style={{gap:14}}>
    <StackHeader title="Báo giá" busy={refreshing} back={back}/>
    <View style={s.panel}>
      <Text accessibilityLiveRegion="polite" style={s.name}>{errors[rejected]}</Text>
      <Text style={s.note}>{error&&error!==errors[rejected]?error:renewable?'Kiểm tra giá và điều kiện mới trước khi đồng ý lại.':'Bạn có thể tìm lại với các điều kiện đã chọn.'}</Text>
    </View>
    {q&&rejected==='ACTIVE_BOOKING_EXISTS'&&<>
      <Action solid title="Đặt thêm phòng" onPress={()=>showSheet(true)}/>
      {sheet&&<ActiveBooking criteria={q.criteria} close={()=>showSheet(false)}
        add={()=>separate?.(q.criteria)} view={()=>void session.request<Stay>('stays/'+q.stayId).then(stay=>{
          if(valid()&&stay.linkedBookingId)open('booking',stay.linkedBookingId)
          else if(valid()){showSheet(false);reject('VERSION_STALE')}
        }).catch(()=>{showSheet(false);report('Không thể tải đặt phòng. Hãy kiểm tra kết nối.')})}/>}
    </>}
    {q?.stayId&&['VERSION_STALE','CONTEXT_STALE'].includes(rejected)&&<>
      <Action solid title="Xem kỳ mới nhất" onPress={()=>latest?.(q.stayId!)}/>
      <Action outline title="Tìm riêng" onPress={()=>separate?.(q.criteria)}/>
    </>}
    {renewable&&<Action solid title={refreshing?'Đang kiểm tra…':'Lấy báo giá mới'} disabled={blocked} onPress={requote}/>}
    <Action outline title="Tìm phòng khác" disabled={refreshing} onPress={()=>search(rejected==='AVAILABILITY_CHANGED')}/>
  </View>
  return <View style={{gap:14}}>
    {kind!=='list'&&<StackHeader busy={sending} title={kind==='quote'?'Báo giá':kind==='result'?'Kết quả yêu cầu':'Chi tiết đặt phòng'} back={back}/>}
    {sending&&kind==='quote'&&<Modal visible transparent onRequestClose={()=>{}}>
      <View accessibilityViewIsModal style={{flex:1,backgroundColor:'rgba(0,0,0,0.48)',justifyContent:'center',padding:20}}>
        <View style={s.panel}>
          <Text accessibilityLiveRegion="polite" style={s.name}>Đang gửi yêu cầu đặt phòng…</Text>
          <Text style={s.note}>Đang kiểm tra lại giá và tình trạng phòng.</Text>
        </View>
      </View>
    </Modal>}
    {sending&&kind!=='quote'&&<Text accessibilityLiveRegion="polite" style={s.name}>Đang gửi yêu cầu…</Text>}
    {!!error&&!offline&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
    {isError?<View style={s.panel}><Text style={s.bad}>Mất kết nối. {fulfilledTimeStamp?'Dữ liệu lưu lúc '+new Date(fulfilledTimeStamp).toLocaleTimeString('vi-VN')+', có thể đã thay đổi.':'Hãy kiểm tra kết nối.'}</Text>
      <Action outline title="Tải lại" onPress={()=>{report('');void refetch()}}/></View>:!skip&&!data?<Text style={s.note}>Đang tải…</Text>:null}
    {intent&&!skip&&<Action title="Kiểm tra yêu cầu trước" outline onPress={()=>open('result')}/>}
    {skip&&intent&&<>
      <Text style={s.name}>Chưa rõ kết quả</Text>
      <Text style={s.note}>Yêu cầu {intent.operation==='CANCEL_BOOKING'?'hủy phòng':intent.operation==='CREATE_QUOTE'?'báo giá':'đặt phòng'} có thể đã được nhận. Gửi lại sẽ dùng đúng mã và nội dung ban đầu.</Text>
      {intent.operation!=='CREATE_QUOTE'&&<Action disabled={sending} solid title="Kiểm tra kết quả" onPress={()=>void submit()}/>}
      <Action disabled={sending} outline title="Gửi lại yêu cầu cũ" onPress={()=>void submit(intent,true)}/>
    </>}
    {skip&&intent===null&&<Text style={s.note}>Không còn yêu cầu cần kiểm tra.</Text>}
    {skip&&<Action disabled={sending} title="Về danh sách đặt phòng" onPress={back}/>}
    {q&&!!error&&!isError&&<Action outline title="Kiểm tra lại báo giá" disabled={isFetching} onPress={()=>{report('');void refetch()}}/>}
    {prior&&q&&prior.roomId===q.roomId&&prior.contextId===q.contextId&&prior.id!==q.id&&<View style={s.panel}>
      <Text style={s.name}>Báo giá cũ → mới</Text>
      <Text style={s.price}>{vnd(prior.price.totalVnd)} → {vnd(q.price.totalVnd)}</Text>
      {q.price.nights.map(n=>{
        const before=prior.price.nights.find(x=>x.date===n.date)
        return before&&<Text key={n.date} style={s.note}>{localDate(n.date)} · {vnd(before.totalVnd)} → {vnd(n.totalVnd)}</Text>
      })}
      <Text style={s.note}>{prior.policy.version===q.policy.version&&prior.policy.summary===q.policy.summary?'Chính sách không đổi':'Chính sách cũ: '+prior.policy.summary+' · Mới: '+q.policy.summary}</Text>
    </View>}
    {q?.stayId&&<View style={s.panel}>
      <Text style={s.label}>{reviewed?'Đang tìm theo kỳ · '+reviewed.label:'Đang kiểm tra kỳ liên kết…'}</Text>
      <Action outline title="Tìm riêng" disabled={sending||!!intent} onPress={()=>separate?.(q.criteria)}/>
    </View>}
    {q&&<Consent retry={fulfilledTimeStamp} key={q.id} quote={q} offset={data.offset!} blocked={blocked||!!error||isFetching||!!q.stayId&&reviewed?.revision!==q.stayRevision} back={requote}
      send={()=>void submit({operation:'CREATE_BOOKING',key:requestId(),body:{quoteId:q.id,contextRevision:q.contextRevision,acceptedPolicyVersion:q.policy.version}})}/>}
    {kind==='list'&&data&&!data.items.length&&<Text style={s.note}>Bạn chưa đặt phòng nào.</Text>}
    {kind==='list'&&!isError&&<Action outline title="Tải lại" disabled={isFetching} onPress={()=>void refetch()}/>}
    {data?.items.map(item=>kind==='list'?<BookingCard item={item} key={item.id} retry={fulfilledTimeStamp} open={open}/>:<View key={item.id} style={{gap:10}}>
      {kind==='result'&&<Text style={s.name}>Đã ghi nhận yêu cầu</Text>}
      <Text style={[s.label,{color:item.status==='REJECTED'?c.danger:c.brand}]} accessibilityLiveRegion="polite">{status[item.status]} · #{item.id.slice(0,8).toUpperCase()}</Text>
      <Summary row={item} retry={fulfilledTimeStamp} compact={kind!=='booking'}/>
      {kind==='booking'&&<WeatherEntry origin={{kind:'booking',id:item.id,version:item.version,locationId:item.criteria.locationId,checkIn:item.criteria.checkIn,checkOut:item.criteria.checkOut}}/>}
      {kind==='booking'?<View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <View style={{flex:1}}>
          <Text accessibilityLiveRegion="polite" style={s.note}>{isFetching?t('booking.loading'):
            t('booking.sync')+' '+new Date(fulfilledTimeStamp!).toLocaleString('vi-VN')}</Text>
          <Text style={s.note}>{t('booking.simulated')}</Text>
        </View>
        <Action icon="refresh" title="" label={t('booking.refresh')} disabled={isFetching||sending}
          onPress={()=>{report('');void refetch()}}/>
      </View>:<Text style={s.note}>Cập nhật {new Date(item.updatedAt).toLocaleString('vi-VN')} · Mô phỏng, không thu tiền</Text>}
      {item.status==='PENDING'&&item.pendingExpiresAt&&<Text style={s.note}>Chờ xử lý đến {new Date(item.pendingExpiresAt).toLocaleTimeString('vi-VN')}. Trạng thái do máy chủ cập nhật.</Text>}
      {kind!=='booking'?<Action outline title="Xem chi tiết" onPress={()=>open('booking',item.id)}/>:<>
        {item.status==='REJECTED'&&<Action solid title="Tìm phòng khác" onPress={()=>search()}/>}
        {ended&&<Text style={s.note}>{t('booking.ended')}</Text>}
        {!ended&&(item.status==='PENDING'||item.status==='CONFIRMED')&&<>
          {item.cancelAllowed&&!blocked&&!isFetching
            ?<Action solid title={t('booking.cancel')} onPress={()=>ask(item)}/>
            :<Pressable accessibilityRole="button" accessibilityState={{disabled:true}} disabled
              style={[s.action,{backgroundColor:c.contextAndDisabledSurface}]}>
              <Text style={[s.label,{color:c.textSecondary}]}>{t('booking.cancel')}</Text>
            </Pressable>}
          {!item.cancelAllowed&&!!item.cancelDeniedReason&&<Text style={s.note}>{item.cancelDeniedReason}</Text>}
        </>}
      </>}
    </View>)}
    {cancel&&<ConfirmDialog title="Hủy đặt phòng?" action="Xác nhận hủy" keep="Giữ đặt phòng"
      error={error} busy={sending} cancel={()=>{ask(undefined);report('')}} confirm={()=>{
        if(blocked||row?.version!==cancel.version||!row.cancelAllowed)return report('Trạng thái đã thay đổi. Đóng để kiểm tra lại.')
        void submit({operation:'CANCEL_BOOKING',id:cancel.id,key:requestId(),body:{expectedVersion:cancel.version,reason:null}})
      }}>
      <Text style={s.label}>#{cancel.id.slice(0,8).toUpperCase()} · {dates(cancel.criteria.checkIn!,cancel.criteria.checkOut!)}</Text>
      <Text style={s.note}>Phòng sẽ được trả lại kho. Bạn không thể hoàn tác thao tác này.</Text>
    </ConfirmDialog>}
  </View>
}
