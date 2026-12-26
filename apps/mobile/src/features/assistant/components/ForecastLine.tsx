import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Text,View} from 'react-native'
import {localDate} from '../../../core/i18n/vi'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {row} from './presentation.styles'

export function ForecastLine({line}:{line:string}){
 const [date,rain,code]=line.split(' · ')
 const n=code?Number(code):-1
 const [icon,title]:[MaterialDesignIconsIconName,string]=n===0?['weather-sunny','Trời quang']:n===1?['weather-partly-cloudy','Ít mây']:n===3?['weather-cloudy','Nhiều mây']:[61,63,65].includes(n)?['weather-rainy','Mưa']:['help-circle-outline','Chưa rõ']
 return <View style={[row,{flexWrap:'wrap',borderTopWidth:1,borderColor:c.divider,paddingVertical:8}]}>
  <Icon name={icon} size={21} color={c.textSecondary}/><Text style={s.note}>{localDate(date).slice(0,5)}</Text>
  <Text style={[s.note,{flexGrow:1}]}>{title}</Text><Text style={s.label}>{rain}</Text>
 </View>
}
