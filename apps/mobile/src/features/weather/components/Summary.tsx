import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Text,View} from 'react-native'
import {type Forecast,timeline} from '../../../domain/weather'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {coverage,short} from '../forecast'
import {w,weather} from '../weather.styles'

export function Summary({f,offline}:{f:Forecast,offline?:boolean}){
  const rows=timeline(f)
  const stale=f.freshness==='STALE'
  const warning=offline||stale||f.coverage!=='FULL'
  const missing=f.missingDates
  const note=[
    offline?'Mất kết nối. Đang xem dữ liệu đã lưu.':stale?'Dữ liệu cũ. Chưa thể cập nhật dự báo.':'',
    !f.days.length?'Chưa có dữ liệu cho các ngày đã chọn.':missing.length?
      'Một số ngày chưa có dự báo: '+missing.slice(0,3).map(short).join(', ')+(missing.length>3?'…':'.'):
      'Đủ ngày nhận và trả phòng.'
  ].filter(Boolean).join(' ')
  return <View accessibilityLiveRegion="polite" style={[w.card,warning&&{backgroundColor:c.warningTint}]}>
    <View style={w.row}>
      <Icon name={offline?'cloud-off-outline':stale?'clock-outline':warning?'alert-outline':'calendar-month-outline'} size={20} color={warning?c.warning:weather.slate}/>
      <Text style={[s.label,{flex:1},warning&&{color:c.warning}]}>{stale||offline?'Dự báo cũ · ':''}{coverage(f)}</Text>
    </View>
    {!!f.days.length&&<View style={{flexDirection:'row',gap:rows.length<=14?5:0}}>
      {rows.map(({date,day})=><View key={date} style={[w.bar,{backgroundColor:day?weather.slate:c.divider}]}/>)}
    </View>}
    <Text style={w.small}>{note}</Text>
  </View>
}
