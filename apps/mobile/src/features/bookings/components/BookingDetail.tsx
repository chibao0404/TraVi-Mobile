import {Pressable,Text,View} from 'react-native'
import {t} from '../../../core/i18n/vi'
import type {Booking} from '../../../domain/booking'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {BookingRequests} from '../../requests/BookingRequests'
import {WeatherEntry} from '../../weather/WeatherEntry'
import {statusText} from '../booking-text'
import type {TransactionsModel} from '../useTransactions'
import {Summary} from './BookingSummary'
import {StayProgress} from './StayProgress'

export function BookingDetail({item,model}:{item:Booking,model:TransactionsModel}){
  const {ask,blocked,ended,fulfilledTimeStamp,isFetching,kind,open,refetch,report,search,sending}=model,stage=model.stage(item)
  return <View style={{gap:8}}>
    {kind==='result'&&<Text style={s.name}>Đã ghi nhận yêu cầu</Text>}
    <Text style={[s.label,{color:item.status==='REJECTED'?c.danger:stage?.phase==='ENDED'?c.textSecondary:c.brand}]} accessibilityLiveRegion="polite">{statusText(item,stage)} · #{item.id.slice(0,8).toUpperCase()}</Text>
    {stage&&<StayProgress value={stage}/>}
    <Summary row={item} retry={fulfilledTimeStamp} compact={kind!=='booking'}/>
    {kind==='booking'&&!ended&&<WeatherEntry origin={{kind:'booking',id:item.id,version:item.version,locationId:item.criteria.locationId,checkIn:item.criteria.checkIn,checkOut:item.criteria.checkOut}}/>}
    {kind==='booking'?<View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      <View style={{flex:1}}>
        <Text accessibilityLiveRegion="polite" style={s.note}>{isFetching?t('booking.loading'):
          t('booking.sync')+' '+new Date(fulfilledTimeStamp!).toLocaleString('vi-VN')}</Text>
        <Text style={s.note}>{t('booking.simulated')}</Text>
      </View>
      <Action icon="refresh" title="" label={t('booking.refresh')} disabled={isFetching||sending}
        onPress={()=>{report('');void refetch()}}/>
    </View>:<Text style={s.note}>Cập nhật {new Date(item.updatedAt).toLocaleString('vi-VN')} · Chưa thu tiền</Text>}
    {item.status==='PENDING'&&item.pendingExpiresAt&&<Text style={s.note}>Chờ xử lý đến {new Date(item.pendingExpiresAt).toLocaleTimeString('vi-VN')}. Trạng thái do máy chủ cập nhật.</Text>}
    {kind!=='booking'?<Action outline title="Xem chi tiết" onPress={()=>open('booking',item.id)}/>:<>
      {item.status==='REJECTED'&&<Action solid title="Tìm phòng khác" onPress={()=>search()}/>}
      <BookingRequests booking={item} ended={ended}/>
      {ended&&<Action solid icon="magnify" title="Tìm phòng cho chuyến sau" onPress={()=>search()}/>}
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
  </View>
}
