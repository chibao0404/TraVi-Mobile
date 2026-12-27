import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Text,View} from 'react-native'
import {WatchList} from '../../features/price-watch/WatchList'
import {TripList} from '../../features/trips/TripList'
import {Rise} from '../../shared/ui/Rise'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import type {ShellModel} from '../useShell'
import {StaysTab} from './StaysTab'

/** The guest's trips: saved itineraries, saved and booked stays. The bell holds the notices. */
export function TripsTab({model}:{model:ShellModel}){
  return <Rise gap={14}>
    <View style={[s.panel,{flexDirection:'row',gap:9,alignItems:'center'}]}>
      <Icon name="bell-ring-outline" size={20} color={c.brand}/>
      <View style={{flex:1,gap:2}}><Text style={s.label}>Smart Notification</Text>
        <Text style={s.note}>Dự báo và gợi ý mỗi ngày, cảnh báo khi kỳ nghỉ gặp thời tiết xấu. Bấm chuông để xem và bật trên máy.</Text></View>
    </View>
    {model.registered&&!model.busy&&<><TripList/><WatchList search={(locationId,label,checkIn,checkOut)=>model.separate({...model.form,locationId,label,checkIn,checkOut})}/></>}
    <StaysTab model={model}/>
  </Rise>
}
