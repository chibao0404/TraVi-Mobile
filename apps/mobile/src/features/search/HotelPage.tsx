import {useState} from 'react'
import {Pressable,Text,View} from 'react-native'
import {roomFor} from '../../domain/beds'
import {type HotelRoom,picks,type Result} from '../../domain/catalog'
import {attr,labels} from '../../shared/ui/labels'
import {Rise} from '../../shared/ui/Rise'
import {Photo} from '../../shared/ui/RoomPhoto'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Amenities} from './components/Amenities'
import {Combos} from './components/Combos'
import {Facilities,withoutFacilities} from './components/Facilities'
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
  const has=room.attributes.filter(a=>a.value===true&&attr[a.attribute]&&!(room.beds?.length&&a.attribute.endsWith('_bed'))).map(a=>a.attribute)
  return <Pressable testID={'other-room-'+room.id} accessibilityRole="button" accessibilityLabel={room.name+', '+state} accessibilityState={{disabled:closed}}
    disabled={closed} onPress={edit} style={({pressed})=>[s.panel,{opacity:pressed?.85:closed?.55:1,transform:[{scale:pressed?.98:1}]}]}>
    <Photo room={room}/>
    <Text style={s.name}>{room.name}</Text>
    <Text style={s.note}>{roomFor(room)}{has.length?' · '+labels(has):''}</Text>
    {!!offer&&<Price price={offer.price}/>}
    <Text style={!offer?s.bad:s.label}>{state}</Text>
  </Pressable>
}
/** Facilities can fill a screen, so a long text starts folded. */
function About({text}:{text:string}){
  const long=text.split('\n').length>3||text.length>200,[open,setOpen]=useState(!long)
  return <View style={{gap:4}}>
    <Text style={s.note} numberOfLines={open?undefined:3}>{text}</Text>
    {long&&<Pressable accessibilityRole="button" accessibilityState={{expanded:open}} hitSlop={10} onPress={()=>setOpen(!open)}>
      <Text style={[s.label,{color:c.brand}]}>{open?'Thu gọn':'Xem thêm'}</Text>
    </Pressable>}
  </View>
}
export function HotelPage({model,active}:{model:ExploreModel,active:Result['items'][number]}){
  const {back,busy,cards,combos,criteria,nights,gate,go,hotel,hotelRooms,ids,inset,limitRoom,select,stale}=model
  const listed=cards.filter(item=>item.room.hotelId===active.room.hotelId&&!!hotel?.roomIds.includes(item.room.id))
  const card=(item:Result['items'][number])=><RoomCard key={item.room.id} item={item} feedback={limitRoom===item.room.id&&<RoomLimit/>} selected={ids.includes(item.room.id)}
    toggle={()=>select(item.room.id)} save={busy||stale?undefined:()=>gate('save',[item.room.id])} open={()=>change({page:'room',roomId:item.room.id,ready:false})}/>
  // The building comes first. The same outside photo is stored once per room, so equal captions count as one.
  const all=[...active.room.images,...(hotelRooms??[]).flatMap(x=>x.room.images)],outside=all.filter(i=>!!hotel&&i.alt.startsWith(hotel.name))
  const building=outside.filter((i,n)=>outside.findIndex(x=>x.alt===i.alt)===n)
  const photos=outside.length?[...building,...active.room.images.filter(i=>!outside.includes(i))]:active.room.images
  const about=hotel?.description?withoutFacilities(hotel.description,hotel.facilities):''
  return <><Hero images={photos} inset={inset} back={back}/>{hotel?.id===active.room.hotelId&&<>
    <View style={[s.line,{gap:8,paddingBottom:18,marginTop:-38,marginHorizontal:-inset,padding:inset,borderTopLeftRadius:26,borderTopRightRadius:26,backgroundColor:c.canvas}]}>
      <PageNotes model={model}/>
      <Text accessibilityRole="header" style={s.title}>{hotel.name}</Text>
      <Amenities rooms={hotelRooms?.map(x=>x.room)??[active.room]}/>
      <HotelFacts hotel={hotel}/>
      <Facilities key={'f'+hotel.id} names={hotel.facilities}/>
      {!!about&&<About key={hotel.id} text={about}/>}
    </View>
    <RoomWeather model={model} kind="hotel" id={hotel.id}/>
    {!!combos?.length&&!listed.length&&<Combos items={combos} alone rooms={undefined} guests={criteria?.guests??0} nights={nights} book={busy||stale?undefined:item=>gate('quote',item.rooms.map(r=>r.room.id),picks(item))}/>}
    <Text accessibilityRole="header" style={s.name}>Tất cả phòng{hotelRooms?' ('+hotelRooms.length+')':''}</Text>
    {hotelRooms?hotelRooms.map((entry,i)=>{
      const item=listed.find(x=>x.room.id===entry.room.id)
      return <Rise key={entry.room.id} order={i}>{item?card(item):<OtherRoom entry={entry} guests={criteria?.guests??1} edit={()=>go('start')}/>}</Rise>
    }):listed.map(card)}
  </>}</>
}
