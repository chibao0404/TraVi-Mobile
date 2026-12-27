import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Text,View} from 'react-native'
import {localDate} from '../../../core/i18n/vi'
import {condition} from '../../../domain/weather'
import {symbols} from '../../weather/components/Days'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {row} from './presentation.styles'

export function ForecastLine({line}:{line:string}){
 const [date,rain,code]=line.split(' · ')
 const title=condition(code?Number(code):null)
 return <View style={[row,{flexWrap:'wrap',borderTopWidth:1,borderColor:c.divider,paddingVertical:8}]}>
  <Icon name={symbols[title]??'help-circle-outline'} size={18} color={c.textSecondary}/><Text style={s.note}>{localDate(date).slice(0,5)}</Text>
  <Text style={[s.note,{flexGrow:1}]}>{title||'Chưa rõ'}</Text><Text style={s.label}>{rain}</Text>
 </View>
}
