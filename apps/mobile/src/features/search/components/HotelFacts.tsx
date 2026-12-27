import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {useEffect,useState} from 'react'
import {Linking,Text,View} from 'react-native'
import {currentPosition,type Point,roadKm} from '../../../core/location'
import {centerText,type Hotel} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

function Line({icon,text}:{icon:MaterialDesignIconsIconName,text:string}){
  return <View style={{flexDirection:'row',gap:8,alignItems:'flex-start'}}>
    <Icon name={icon} size={18} color={c.textSecondary}/><Text style={[s.note,{flex:1}]}>{text}</Text>
  </View>
}
/** Address, distance to the city centre and to the guest. The first visit asks for location access. */
export function HotelFacts({hotel}:{hotel:Hotel}){
  const [me,locate]=useState<Point|null>(),[denied,deny]=useState(false)
  async function find(again=false){
    const point=await currentPosition(again)
    locate(point);deny(!point)
    // A system that no longer prompts leaves only its settings screen.
    if(again&&!point)await Linking.openSettings().catch(()=>{})
  }
  useEffect(()=>{void find()},[])
  const at=hotel.latitude!=null&&hotel.longitude!=null?{latitude:hotel.latitude,longitude:hotel.longitude}:null
  const centre=centerText(hotel.distanceToCenterKm,hotel.centerName)
  return <View style={{gap:8}}>
    <Line icon="map-marker-outline" text={hotel.address.includes(hotel.location.label)?hotel.address:hotel.address+', '+hotel.location.label}/>
    {!!centre&&<Line icon="city-variant-outline" text={centre}/>}
    {!!me&&!!at&&<Line icon="crosshairs-gps" text={'Cách vị trí của bạn khoảng '+roadKm(me,at).toLocaleString('vi-VN')+' km'}/>}
    <Line icon="clock-outline" text={'Nhận phòng '+hotel.checkInTime+' · Trả phòng '+hotel.checkOutTime}/>
    {denied&&!!at&&<Action outline icon="crosshairs-gps" title="Cho phép vị trí để xem khoảng cách" onPress={()=>void find(true)}/>}
  </View>
}
