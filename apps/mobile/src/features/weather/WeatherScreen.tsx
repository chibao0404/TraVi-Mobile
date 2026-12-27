import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {ScrollView,Text,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {Action} from '../../shared/ui/Action'
import {StackHeader} from '../../shared/ui/Headers'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Days} from './components/Days'
import {ForecastSource} from './components/ForecastSource'
import {Summary} from './components/Summary'
import {label,period,type Props} from './forecast'
import {useForecast} from './useForecast'
import {w} from './weather.styles'

export function WeatherScreen({origin:o,back,choose,context}:Props&{back:()=>void}){
  const {forecast:f,offline,busy,reload}=useForecast(o)
  const dated=!!o.checkIn&&!!o.checkOut
  const originLabel=context??(o.kind==='stay'?'Theo kỳ đã lưu':o.kind==='booking'?'Theo đặt phòng #'+o.id.slice(0,8).toUpperCase():
    o.kind==='public'?'Theo liên kết':'Theo ngày đang tìm')
  return <SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
    <View style={{paddingHorizontal:12,paddingVertical:6}}><StackHeader title="Thời tiết" back={back}/></View>
    <ScrollView contentContainerStyle={{paddingHorizontal:12,paddingTop:8,gap:10,paddingBottom:36}}>
      <View style={{gap:6}}>
        <Text accessibilityRole="header" style={s.title}>{label(o)}</Text>
        {dated&&<View style={w.row}><Icon name="calendar-blank-outline" size={17} color={c.textSecondary}/>
          <Text style={[w.small,{flex:1}]}>{period(o)} · Giờ địa phương</Text></View>}
        <View style={w.row}><Icon name="map-marker-outline" size={17} color={c.textSecondary}/>
          <Text style={[w.small,{flex:1}]}>{originLabel}</Text></View>
      </View>
      {busy?<Text accessibilityLiveRegion="polite" style={s.note}>Đang tải dự báo…</Text>:
        !dated?<View style={w.card}><Text style={s.label}>Chọn đủ ngày để xem dự báo cho kỳ nghỉ.</Text>
          {choose&&o.kind!=='booking'&&<Action solid title={o.kind==='public'?'Về tìm phòng để chọn ngày':'Chọn ngày'} onPress={choose}/>}</View>:
        !f?<View style={w.card}><Text accessibilityLiveRegion="polite" style={s.name}>Chưa tải được dự báo</Text>
          <Text style={s.note}>{offline?'Kiểm tra kết nối mạng rồi thử lại.':'Vui lòng thử lại sau ít giây.'}</Text>
          <Action title="Thử lại" icon="refresh" solid onPress={()=>reload()}/></View>:
        <>
          <Summary f={f} offline={offline}/>
          {f.days.length>0&&<Days f={f}/>}
          <ForecastSource f={f} reload={reload}/>
        </>}
      {dated&&choose&&o.kind!=='booking'&&o.kind!=='public'&&
        <Action title={o.kind==='stay'?'Sửa ngày của kỳ lưu trú':'Đổi ngày'} icon="calendar-month-outline" onPress={choose}/>}
      <View style={[w.row,{borderTopWidth:1,borderColor:c.divider,paddingTop:9}]}>
        <Icon name="bell-outline" size={18} color={c.textSecondary}/>
        <Text style={[w.small,{flex:1}]}>Smart Notification báo khi kỳ nghỉ gặp thời tiết xấu.</Text>
      </View>
    </ScrollView>
  </SafeAreaView>
}
