import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Pressable,Text,View} from 'react-native'
import {localDate} from '../../../core/i18n/vi'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

export type StayChoice={kind:'BOOKING'|'TRIP',title:string,checkIn:string,checkOut:string,ask:string}
const short=(date:string)=>localDate(date).slice(0,5)
/** The guest's booked stays and saved itineraries. A tap asks the same question about that one. */
export function StayChoices({items,choose}:{items:StayChoice[],choose?:(ask:string)=>void}){
  return <View style={{gap:7}}>{items.map(({kind,title,checkIn,checkOut,ask})=>{
    const what=(kind==='BOOKING'?'Kỳ lưu trú':'Lịch trình')+' · '+short(checkIn)+'–'+short(checkOut)
    return <Pressable key={ask} accessibilityRole="button" accessibilityLabel={title+', '+what} accessibilityState={{disabled:!choose}} disabled={!choose} onPress={()=>choose?.(ask)}
      style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:9,minHeight:48,paddingHorizontal:10,paddingVertical:7,borderRadius:14,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas,opacity:!choose?.5:pressed?.6:1})}>
      <Icon name={kind==='BOOKING'?'bed-outline':'map-outline'} size={19} color={c.brand}/>
      <View style={{flex:1}}><Text numberOfLines={1} style={s.label}>{title}</Text><Text style={s.note}>{what}</Text></View>
      <Icon name="chevron-right" size={18} color={c.textSecondary}/>
    </Pressable>
  })}</View>
}
