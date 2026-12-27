import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Linking,Text,View} from 'react-native'
import {localDate} from '../../../core/i18n/vi'
import {mapUrl,type TripPlace,weekday} from '../../../domain/trip'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

export type Advice={date:string,kind:'VISIT'|'PACK',title:string,detail:string,place:Pick<TripPlace,'name'|'address'|'latitude'|'longitude'>|null}
/** What to do about the forecast of a booked stay. Nothing here changes the booking or a saved trip. */
export function WeatherAdvice({items}:{items:Advice[]}){
  return <View style={[s.panel,{gap:8}]}>
    <Text accessibilityRole="header" style={s.label}>Gợi ý theo thời tiết</Text>
    {items.map(({date,kind,title,detail,place})=><View key={date+title} style={{flexDirection:'row',gap:8,borderTopWidth:1,borderColor:c.divider,paddingTop:7}}>
      <Icon name={kind==='PACK'?'bag-suitcase-outline':'map-marker-outline'} size={18} color={c.brand}/>
      <View style={{flex:1,gap:2}}><Text style={s.note}>{weekday(date)}, {localDate(date).slice(0,5)}</Text><Text style={s.label}>{title}</Text><Text style={s.note}>{detail}</Text></View>
      {place&&<Action small title="" icon="map-outline" label={'Mở bản đồ '+place.name} onPress={()=>void Linking.openURL(mapUrl(place)).catch(()=>{})}/>}
    </View>)}
  </View>
}
