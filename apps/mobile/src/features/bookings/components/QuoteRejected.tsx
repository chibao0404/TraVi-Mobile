import {Text,View} from 'react-native'
import {session} from '../../../core/session/native'
import type {Stay} from '../../../domain/stay'
import {ActiveBooking} from '../../../shared/stay-scope/StayScope'
import {Action} from '../../../shared/ui/Action'
import {StackHeader} from '../../../shared/ui/Headers'
import {s} from '../../../shared/ui/styles'
import {errors} from '../booking-text'
import type {TransactionsModel} from '../useTransactions'

export function QuoteRejected({model}:{model:TransactionsModel}){
  const {back,blocked,error,latest,open,q,refreshing,reject,rejected,renewable,report,requote,search,separate,sheet,
    showSheet,valid}=model
  return <View style={{gap:14}}>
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
}
