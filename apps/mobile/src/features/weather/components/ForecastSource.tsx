import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Linking,Pressable,Text,View} from 'react-native'
import type {Forecast} from '../../../domain/weather'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {source,time} from '../forecast'
import {w} from '../weather.styles'

export function ForecastSource({f,reload}:{f:Forecast,reload:()=>void}){
  return <View style={w.spread}>
    <View style={{gap:3,flexGrow:1,flexBasis:180}}>
      <Text style={w.small}>Nguồn dự báo</Text>
      <Text style={s.label}>{source(f)}</Text>
      {f.fetchedAt&&<Text style={w.small}>Lấy lúc {time(f.fetchedAt,f.timezone)}</Text>}
      {f.sourceTime&&<Text style={w.small}>Giờ từ nguồn {time(f.sourceTime,f.timezone)}</Text>}
      {f.source==='OPEN_METEO'&&<Action title="Open-Meteo · CC BY 4.0" onPress={()=>void Linking.openURL('https://open-meteo.com/')}/>}
    </View>
    <Pressable accessibilityRole="button" onPress={()=>reload()}
      style={({pressed})=>[w.row,{minHeight:40,minWidth:48,paddingHorizontal:6,opacity:pressed?.65:1,flexWrap:'wrap'}]}>
      <Icon name="refresh" size={18} color={c.brand}/><Text style={[s.label,{color:c.brand}]}>Tải lại</Text>
    </Pressable>
  </View>
}
