import {ActivityIndicator,Text,View} from 'react-native'
import {useEffect,useRef} from 'react'
import {placeName} from '../../core/places'
import {picks,type Result} from '../../domain/catalog'
import {SheetHost} from '../../shared/search-form/Sheet'
import {Action} from '../../shared/ui/Action'
import {Rise} from '../../shared/ui/Rise'
import {labels} from '../../shared/ui/labels'
import {scrollSpot,watchScroll} from '../../shared/ui/scroll-watch'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Combos} from './components/Combos'
import {RoomCard} from './components/RoomCard'
import {DatesButton,Notice,PageHeader,PeopleButton,RoomLimit} from './components/SearchParts'
import {SortBar} from './components/SortBar'
import {change,type ExploreModel} from './useExplore'

/** The next page is asked for this many screens before the end. */
const ahead=2
/** Loads the next rooms by itself near the end. One request per page: after a failure only a tap asks again. */
function MoreRooms({cursor,count,paging,next}:{cursor:string,count:number,paging:ExploreModel['paging'],next:()=>void}){
  const asked=useRef<string|null>(null),latest=useRef({cursor,paging,next})
  latest.current={cursor,paging,next}
  const look=()=>{
    const {y,view,content}=scrollSpot(),{cursor,paging,next}=latest.current
    // A position beyond the end still belongs to the page the guest came from.
    if(!view||!content||y>content||content-y-view>=view*ahead||paging!=='idle'||asked.current===cursor)return
    asked.current=cursor
    next()
  }
  useEffect(()=>watchScroll(look),[])
  // Rooms that arrived while the guest was already at the end cause no scroll event.
  useEffect(()=>{const frame=requestAnimationFrame(look);return ()=>cancelAnimationFrame(frame)},[count,paging])
  return paging==='error'?<Action outline icon="refresh" title="Tải tiếp phòng" onPress={next}/>:
    <View accessibilityLiveRegion="polite" style={{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8,paddingVertical:12}}>
      <ActivityIndicator color={c.brand}/><Text style={s.note}>Đang tải thêm phòng…</Text>
    </View>
}
export function ResultsPage({model,result}:{model:ExploreModel,result:Result}){
  const {busy,cards,criteria,filter,find,form,gate,go,host,ids,inset,limitRoom,nights,owner,paging,pending,select,
    stale,update}=model
  const groups=result.combos??[]
  return <><PageHeader model={model}/><Text style={s.title}>{form.near?'Gần '+form.near.label:form.label??placeName(form.locationId)??'Điểm đến'} · {cards.length||!groups.length?cards.length+(result.nextCursor?'+':'')+' phòng':groups.length+' cách ghép phòng'}</Text>
    <View style={{gap:8,paddingBottom:12,borderBottomWidth:1,borderColor:c.divider}}><DatesButton model={model}/><PeopleButton model={model}/></View>
    <SortBar near={!!form.near} value={filter.sort} inset={inset} choose={sort=>update({...form,filters:{...filter,sort}})}/>
    <Notice model={model}/>
    {!!filter.mandatory.length&&<Text style={s.note}>Bắt buộc · {labels(filter.mandatory)}</Text>}
    {!cards.length&&!groups.length&&<><Text style={s.name}>Chưa có phòng đáp ứng các điều kiện này</Text>
      <Text style={s.note}>Thử chỉnh ngày ở, ngân sách hoặc bộ lọc. Các điều kiện vẫn được giữ nguyên.</Text>
      <Action title="Sửa nhu cầu" onPress={()=>go('start')}/></>}
    {cards.map((item,i)=><Rise key={item.room.id} order={i}><RoomCard item={item} feedback={limitRoom===item.room.id&&<RoomLimit/>} selected={ids.includes(item.room.id)}
      open={()=>go('room',item.room.id)} toggle={()=>select(item.room.id)} save={busy||stale?undefined:()=>gate('save',[item.room.id])}/></Rise>)}
    {!result.nextCursor&&<Combos items={groups} alone={!cards.length&&!filter.rooms} rooms={filter.rooms} guests={criteria?.guests??0} nights={nights} open={item=>{go('hotel');change({card:{room:item.rooms[0].room,hotelName:item.hotelName},roomId:item.rooms[0].room.id,hotelFirst:true,origin:'results'})}} book={busy||stale?undefined:item=>gate('quote',item.rooms.map(r=>r.room.id),picks(item))}/>}
    {result.nextCursor&&<MoreRooms cursor={result.nextCursor} count={cards.length} paging={paging} next={()=>void find(form,false,true)}/>}
    <SheetHost control={host} pending={pending} owner={owner}/>
  </>
}
