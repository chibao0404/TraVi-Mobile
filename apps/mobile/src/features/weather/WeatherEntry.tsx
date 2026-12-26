import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Modal,Pressable,Text,View} from 'react-native'
import {useState} from 'react'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {cached,coverage,keyOf,label,period,type Props,source} from './forecast'
import {w,weather} from './weather.styles'
import {WeatherScreen} from './WeatherScreen'

export function WeatherEntry({origin,choose,context}:Props){
  const [opened,set]=useState('')
  const key=keyOf(origin)
  const close=()=>set('')
  const f=cached(origin,key)
  const detail=period(origin,true)+(f?' · '+source(f):'')
  const status=f?(f.freshness==='STALE'?'Dự báo cũ · ':'')+coverage(f):'Xem dự báo'
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={['Xem thời tiết',label(origin),detail,status].join(' · ')}
      onPress={()=>set(key)} style={({pressed})=>[w.card,w.row,{minHeight:56,opacity:pressed?.72:1}]}>
      <View style={w.tile}><Icon name="weather-partly-cloudy" size={26} color={weather.slate}/></View>
      <View style={{flex:1,gap:4}}>
        <Text style={s.label}>Thời tiết kỳ nghỉ</Text>
        <Text style={w.small}>{detail}</Text>
        <Text style={[s.label,{fontSize:14,color:f&&(f.freshness==='STALE'||f.coverage!=='FULL')?c.warning:weather.slate}]}>{status}</Text>
      </View>
      <Icon name="chevron-right" size={22} color={c.textSecondary}/>
    </Pressable>
    {opened===key&&<Modal visible animationType="slide" onRequestClose={close}>
      <WeatherScreen origin={origin} context={context} back={close} choose={choose?()=>{close();choose()}:undefined}/>
    </Modal>}
  </>
}
