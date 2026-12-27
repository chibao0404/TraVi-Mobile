import {Text,View} from 'react-native'
import type {OpenFlow} from '../../../data/bookings.api'
import type {Booking} from '../../../domain/booking'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import type {Progress} from '../../../domain/stay-progress'
import {statusText} from '../booking-text'
import {Summary} from './BookingSummary'
import {StayProgress} from './StayProgress'

export function BookingCard({item,stage,retry,open}:{item:Booking,stage:Progress|null,retry?:number,open:OpenFlow}){
  const tone={PENDING:c.warning,CONFIRMED:c.success,CANCELLED:c.textSecondary,REJECTED:c.danger}
  return <View style={s.panel}>
    <Text style={[s.label,{color:stage?.phase==='ENDED'?c.textSecondary:tone[item.status]}]} accessibilityLiveRegion="polite">{statusText(item,stage)} · #{item.id.slice(0,8).toUpperCase()}</Text>
    <Summary row={item} compact retry={retry}/>
    {stage&&<StayProgress compact value={stage}/>}
    <Text style={s.note}>Cập nhật {new Date(item.updatedAt).toLocaleString('vi-VN')}</Text>
    <Action outline title="Xem chi tiết" onPress={()=>open('booking',item.id)}/>
  </View>
}
