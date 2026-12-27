import {Text,View} from 'react-native'
import {placeName} from '../../core/places'
import {type Result} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {labels} from '../../shared/ui/labels'
import {Motion} from '../../shared/ui/Motion'
import {s} from '../../shared/ui/styles'
import {c,motionMs} from '../../shared/ui/tokens'
import {WatchToggle} from '../price-watch/WatchToggle'
import {Amenities} from './components/Amenities'
import {Hero} from './components/Hero'
import {Facilities} from './components/Facilities'
import {HotelFacts} from './components/HotelFacts'
import {CompareToggle} from './components/RoomCard'
import {Notice,PageNotes,RoomLimit,RoomWeather,StayInfo} from './components/SearchParts'
import type {ExploreModel} from './useExplore'

type Item=Result['items'][number]
function MatchSummary({item:x}:{item:Item}){
  return <>
    {!!x.matched.length&&<Text style={s.label}>Khớp · {labels(x.matched)}</Text>}
    {!!x.unmatched.length&&<Text style={s.note}>Không khớp · {labels(x.unmatched)}</Text>}
    {!!x.unknown.length&&<Text style={s.note}>Chưa rõ · {labels(x.unknown)}</Text>}
    {!!(x.unknown.length+x.unmatched.length)&&<Text style={s.note}>{x.matched.length?'Khớp một phần':'Chưa có ưu tiên khớp'}</Text>}
  </>
}
export function RoomPage({model,active}:{model:ExploreModel,active:Item}){
  const {back,detail,form,go,hotel,ids,inset,limitRoom,select}=model
  return <><Hero images={active.room.images} inset={inset} back={back}/>{detail?.id===active.room.id&&<Motion ms={motionMs.roomDetail}>
    <View style={{backgroundColor:c.canvas,borderTopLeftRadius:26,borderTopRightRadius:26,marginHorizontal:-inset,marginTop:-38,padding:inset,gap:8}}>
      <PageNotes model={model}/>
      <View style={s.row}>
        <Text style={[s.title,{flexGrow:1,flexBasis:140,flexShrink:1}]}>{detail.name}</Text>
        <View style={{marginLeft:'auto',maxWidth:'100%'}}>
          <CompareToggle compact selected={ids.includes(detail.id)} toggle={()=>select(detail.id)}/>
        </View>
      </View>
      {limitRoom===detail.id&&<RoomLimit/>}
      <StayInfo model={model}/>
      <Action outline title={active.hotelName+' · '+(form.label??placeName(form.locationId)??'Điểm đến')} icon="chevron-right" onPress={()=>go('hotel')}/>
      {!!form.checkIn&&!!form.checkOut&&<WatchToggle roomId={detail.id} checkIn={form.checkIn} checkOut={form.checkOut}/>}
      {hotel?.id===active.room.hotelId&&<><HotelFacts hotel={hotel}/><Facilities key={hotel.id} names={hotel.facilities}/></>}
    </View>
    <View style={[s.line,{gap:9,paddingBottom:16}]}>
    <Text style={s.name}>Thông tin phòng</Text>
    {!!detail.description&&<Text style={s.note}>{detail.description}</Text>}
    <Amenities rooms={[detail]}/>
    <Notice model={model}/>
    <MatchSummary item={active}/>
    <RoomWeather model={model} kind="room" id={detail.id}/>
    </View>
    <View style={{gap:8,backgroundColor:c.surfaceSubtle,padding:12,borderRadius:16}}>
    <Text style={s.name}>Chính sách</Text>
    {detail.policy.summary.split('\n').map(line=><Text key={line} style={s.note}>{line}</Text>)}
    </View>
  </Motion>}</>
}
