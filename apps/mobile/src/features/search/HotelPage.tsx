import {Pressable,Text,View} from 'react-native'
import type {HotelRoom,Result} from '../../domain/catalog'
import {attr,labels} from '../../shared/ui/labels'
import {Rise} from '../../shared/ui/Rise'
import {Photo} from '../../shared/ui/RoomPhoto'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Amenities} from './components/Amenities'
import {HotelFacts} from './components/HotelFacts'
import {Hero} from './components/Hero'
import {Price} from './components/Price'
import {RoomCard} from './components/RoomCard'
import {PageNotes,RoomLimit,RoomWeather} from './components/SearchParts'
import {change,type ExploreModel} from './useExplore'

/** A room outside the search result: sold out, too small for the party, or over the budget or a required filter.
 * The server only quotes rooms that meet the search, so the last kind leads back to the form. */
function OtherRoom({entry,guests,edit}:{entry:HotelRoom,guests:number,edit:()=>void}){
  const {room,offer}=entry,small=room.capacity<guests,closed=!offer||small
  const state=!offer?'Hết phòng':small?'Không đủ chỗ cho '+guests+' khách':'Ngoài điều kiện đang tìm · Chạm để sửa nhu cầu'
  const has=room.attributes.filter(a=>a.value===true&&attr[a.attribute]).map(a=>a.attribute)
  return <Pressable testID={'other-room-'+room.id} accessibilityRole="button" accessibilityLabel={room.name+', '+state} accessibilityState={{disabled:closed}}
    disabled={closed} onPress={edit} style={({pressed})=>[s.panel,{opacity:pressed?.85:closed?.55:1,transform:[{scale:pressed?.98:1}]}]}>
    <Photo room={room}/>
    <Text style={s.name}>{room.name}</Text>
    <Text style={s.note}>Tối đa {room.capacity} khách{has.length?' · '+labels(has):''}</Text>
    {!!offer&&<Price price={offer.price}/>}
    <Text style={!offer?s.bad:s.label}>{state}</Text>
  </Pressable>
}
export function HotelPage({model,active}:{model:ExploreModel,active:Result['items'][number]}){
  const {back,busy,cards,criteria,gate,go,hotel,hotelRooms,ids,inset,limitRoom,select,stale}=model
  const listed=cards.filter(item=>item.room.hotelId===active.room.hotelId&&!!hotel?.roomIds.includes(item.room.id))
  const card=(item:Result['items'][number])=><RoomCard key={item.room.id} item={item} feedback={limitRoom===item.room.id&&<RoomLimit/>} selected={ids.includes(item.room.id)}
    toggle={()=>select(item.room.id)} save={busy||stale?undefined:()=>gate('save',[item.room.id])} open={()=>change({page:'room',roomId:item.room.id,ready:false})}/>
  return <><Hero images={active.room.images} inset={inset} back={back}/>{hotel?.id===active.room.hotelId&&<>
    <View style={[s.line,{gap:10,paddingBottom:18,marginTop:-38,marginHorizontal:-inset,padding:inset,borderTopLeftRadius:26,borderTopRightRadius:26,backgroundColor:c.canvas}]}>
      <PageNotes model={model}/>
      <Text accessibilityRole="header" style={s.title}>{hotel.name}</Text>
      <Amenities rooms={hotelRooms?.map(x=>x.room)??[active.room]}/>
      <HotelFacts hotel={hotel}/>
      {!!hotel.description&&<Text style={s.note}>{hotel.description}</Text>}
    </View>
    <RoomWeather model={model} kind="hotel" id={hotel.id}/>
    <Text accessibilityRole="header" style={s.name}>Tất cả phòng{hotelRooms?' ('+hotelRooms.length+')':''}</Text>
    {hotelRooms?hotelRooms.map((entry,i)=>{
      const item=listed.find(x=>x.room.id===entry.room.id)
      return <Rise key={entry.room.id} order={i}>{item?card(item):<OtherRoom entry={entry} guests={criteria?.guests??1} edit={()=>go('start')}/>}</Rise>
    }):listed.map(card)}
  </>}</>
}
