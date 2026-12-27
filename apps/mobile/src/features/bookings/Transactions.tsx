import {ActivityIndicator,Modal,Text,View} from 'react-native'
import {requestId} from '../../data/booking-journal'
import {Action} from '../../shared/ui/Action'
import {StackHeader} from '../../shared/ui/Headers'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {BookingCard} from './components/BookingCard'
import {BookingDetail} from './components/BookingDetail'
import {CancelBooking} from './components/CancelBooking'
import {Consent} from './components/Consent'
import {PendingRequest} from './components/PendingRequest'
import {QuoteChange} from './components/QuoteChange'
import {QuoteRejected} from './components/QuoteRejected'
import {type TransactionsProps,useTransactions} from './useTransactions'

export function Transactions(props:TransactionsProps){
  const model=useTransactions(props)
  const {back,blocked,cancel,data,error,fulfilledTimeStamp,intent,isError,isFetching,kind,offline,open,prior,q,refetch,
    rejected,report,requote,reviewed,sending,separate,skip,submit}=model
  if(isError&&!offline)return <View style={s.panel}>
    <Text style={s.bad}>Không thể mở dữ liệu này. Kiểm tra tài khoản và quyền truy cập.</Text>
    <Action outline title="Tải lại" onPress={refetch}/>
    <Action title="Quay lại" onPress={back}/>
  </View>
  if(kind==='quote'&&rejected)return <QuoteRejected model={model}/>
  return <View style={{gap:10}}>
    {kind!=='list'&&<StackHeader busy={sending} title={kind==='quote'?'Kiểm tra và đặt phòng':kind==='result'?'Kết quả yêu cầu':'Chi tiết đặt phòng'} back={back}/>}
    {sending&&kind==='quote'&&<Modal visible transparent onRequestClose={()=>{}}>
      <View accessibilityViewIsModal style={{flex:1,backgroundColor:'rgba(0,0,0,0.48)',justifyContent:'center',padding:16}}>
        <View style={s.panel}>
          <ActivityIndicator color={c.brand}/>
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
    {skip&&<PendingRequest model={model}/>}
    {q&&!!error&&!isError&&<Action outline title="Kiểm tra lại báo giá" disabled={isFetching} onPress={()=>{report('');void refetch()}}/>}
    {prior&&q&&prior.roomId===q.roomId&&prior.contextId===q.contextId&&prior.id!==q.id&&<QuoteChange before={prior} after={q}/>}
    {q?.stayId&&<View style={s.panel}>
      <Text style={s.label}>{reviewed?'Đang tìm theo kỳ · '+reviewed.label:'Đang kiểm tra kỳ liên kết…'}</Text>
      <Action outline title="Tìm riêng" disabled={sending||!!intent} onPress={()=>separate?.(q.criteria)}/>
    </View>}
    {q&&<Consent retry={fulfilledTimeStamp} key={q.id} quote={q} offset={data!.offset!} blocked={blocked||!!error||isFetching||!!q.stayId&&reviewed?.revision!==q.stayRevision} back={requote}
      send={()=>void submit({operation:'CREATE_BOOKING',key:requestId(),body:{quoteId:q.id,contextRevision:q.contextRevision,acceptedPolicyVersion:q.policy.version}})}/>}
    {kind==='list'&&data&&!data.items.length&&<Text style={s.note}>Bạn chưa đặt phòng nào.</Text>}
    {kind==='list'&&!isError&&<Action outline title="Tải lại" disabled={isFetching} onPress={()=>void refetch()}/>}
    {data?.items.map(item=>kind==='list'?<BookingCard item={item} stage={model.stage(item)} key={item.id} retry={fulfilledTimeStamp} open={open}/>:<BookingDetail key={item.id} item={item} model={model}/>)}
    {cancel&&<CancelBooking booking={cancel} model={model}/>}
  </View>
}
