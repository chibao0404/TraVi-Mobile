import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {ScrollView,Text,View} from 'react-native'
import {condition,forecastFrom,type Origin,timeline} from '../../../domain/weather'
import {localDate} from '../../../core/i18n/vi'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {period,short,source,time} from '../forecast'
import {useForecast} from '../useForecast'
import {w,weather} from '../weather.styles'
import {symbols} from './Days'

/** The stay's forecast, read from the server's stored hourly data and shown in the page itself. */
export function InlineForecast({origin}:{origin:Origin}){
  const {forecast:f,busy,reload}=useForecast(origin)
  return <View style={[w.card,{gap:10}]}>
    <View style={w.spread}><Text accessibilityRole="header" style={s.name}>Thời tiết kỳ nghỉ</Text><Text style={w.small}>{period(origin,true)}</Text></View>
    {busy?<Text accessibilityLiveRegion="polite" style={s.note}>Đang tải dự báo…</Text>:
      !f?<><Text style={s.note}>Chưa tải được dự báo.</Text><Action title="Thử lại" icon="refresh" onPress={()=>reload()}/></>:
      !f.days.length?<Text style={s.note}>{f.status==='OUT_OF_RANGE'&&origin.checkIn?'Còn hơn 15 ngày nên chưa có dự báo. Từ '+localDate(forecastFrom(origin.checkIn)).slice(0,5)+' sẽ có dự báo cho ngày nhận phòng.':'Chưa có dự báo cho kỳ này.'}</Text>:<>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
          {timeline(f).map(({date,day})=>{
            const text=condition(day?.weatherCode??null)
            const temperature=day?.temperatureMinC!=null&&day.temperatureMaxC!=null?Math.round(day.temperatureMinC)+'–'+Math.round(day.temperatureMaxC)+'°':'—'
            const rain=day?.rainProbabilityPct==null?'—':day.rainProbabilityPct+'%'
            return <View key={date} accessible accessibilityLabel={short(date)+', '+(text||'chưa rõ')+', '+temperature+', khả năng mưa '+rain}
              style={{alignItems:'center',gap:4,minWidth:64,paddingVertical:8,paddingHorizontal:6,borderRadius:14,backgroundColor:c.canvas}}>
              <Text style={s.label}>{short(date)}</Text>
              <Icon name={symbols[text]??'minus-circle-outline'} size={26} color={weather.slate}/>
              <Text style={w.small}>{temperature}</Text>
              <Text style={[w.small,{color:weather.slate,fontWeight:'700'}]}>{rain}</Text>
            </View>
          })}
        </ScrollView>
        <Text style={w.small}>Nhiệt độ và khả năng mưa · {source(f)}{f.fetchedAt?' · cập nhật '+time(f.fetchedAt,f.timezone):''}{f.freshness==='STALE'?' · dự báo cũ':''}</Text>
      </>}
  </View>
}
