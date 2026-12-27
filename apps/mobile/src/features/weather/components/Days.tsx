import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Text,useWindowDimensions,View} from 'react-native'
import React from 'react'
import {condition,type Forecast,timeline} from '../../../domain/weather'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {short} from '../forecast'
import {w,weather} from '../weather.styles'

export const symbols:Record<string,React.ComponentProps<typeof Icon>['name']>={
  'Mưa':'weather-rainy','Mưa phùn':'weather-rainy','Nhiều mây':'weather-cloudy','Ít mây':'weather-partly-cloudy',
  'Trời quang':'weather-sunny','Sương mù':'weather-fog','Tuyết':'weather-snowy','Dông':'weather-lightning'
}
export function Days({f}:{f:Forecast}){
  const {fontScale,width}=useWindowDimensions()
  const stack=width/fontScale<300
  return <>
    <View style={w.spread}><Text style={s.name}>Dự báo từng ngày</Text><Text style={w.small}>Khả năng mưa cao nhất trong ngày</Text></View>
    <View style={[w.card,{paddingVertical:0,gap:0,backgroundColor:c.canvas}]}>
      {timeline(f).map(({day,date},i)=>{
        const description=condition(day?.weatherCode??null)
        const weekday=['CN','T2','T3','T4','T5','T6','T7'][new Date(date).getUTCDay()]
        const low=day?.temperatureMinC,high=day?.temperatureMaxC
        const temperature=low!=null&&high!=null?low+'–'+high+' °C':low!=null?'Thấp nhất '+low+' °C':high!=null?'Cao nhất '+high+' °C':''
        return <View key={date} accessible style={[w.line,{borderTopWidth:i?1:0}]}>
          <View style={w.spread}>
            <Text style={s.label}>{weekday}, {short(date)}</Text>
            {(!i||date===f.checkOut)&&<Text style={w.small}>{!i?'Nhận phòng':'Trả phòng'}</Text>}
          </View>
          <View style={stack?{gap:4}:w.row}>
            <View style={[w.row,!stack&&{flex:1}]}>
              <View style={[w.tile,!day&&{backgroundColor:c.surfaceSubtle}]}>
                <Icon name={symbols[description]??'minus-circle-outline'} size={22} color={day?weather.slate:c.textSecondary}/>
              </View>
              <View style={{flex:1}}>
                <Text style={s.label}>{day?description||'Chưa rõ trạng thái':'Chưa có dự báo cho ngày này'}</Text>
                {!!temperature&&<Text style={w.small}>{temperature}</Text>}
              </View>
            </View>
            <View style={stack?w.spread:{alignItems:'flex-end',maxWidth:'43%'}}>
              <Text style={w.rain}>{day?.rainProbabilityPct==null?'—':day.rainProbabilityPct+'%'}</Text>
              {!!day&&<Text style={w.small}>{day.rainProbabilityPct===null?'Chưa có xác suất mưa':'Khả năng mưa'}</Text>}
            </View>
          </View>
        </View>
      })}
    </View>
  </>
}
