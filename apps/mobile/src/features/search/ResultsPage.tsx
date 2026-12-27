import {Text,View} from 'react-native'
import {placeName} from '../../core/places'
import {picks,type Result} from '../../domain/catalog'
import {SheetHost} from '../../shared/search-form/Sheet'
import {Action} from '../../shared/ui/Action'
import {Rise} from '../../shared/ui/Rise'
import {labels} from '../../shared/ui/labels'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Combos} from './components/Combos'
import {RoomCard} from './components/RoomCard'
import {DatesButton,Notice,PageHeader,PeopleButton,RoomLimit} from './components/SearchParts'
import {SortBar} from './components/SortBar'
import type {ExploreModel} from './useExplore'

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
    {!result.nextCursor&&<Combos items={groups} alone={!cards.length&&!filter.rooms} rooms={filter.rooms} guests={criteria?.guests??0} nights={nights} book={busy||stale?undefined:item=>gate('quote',item.rooms.map(r=>r.room.id),picks(item))}/>}
    {result.nextCursor&&<Action title={paging==='loading'?'Đang tải…':paging==='error'?'Thử tải thêm':'Xem thêm phòng'}
      disabled={paging==='loading'} onPress={()=>void find(form,false,true)}/>}
    <SheetHost control={host} pending={pending} owner={owner}/>
  </>
}
