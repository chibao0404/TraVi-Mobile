import {useEffect,useState} from 'react'
import {Text,View} from 'react-native'
import {useSelector} from 'react-redux'
import {vnd} from '../../core/i18n/vi'
import type {State} from '../../data/store'
import {canCompare,picks} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {Motion} from '../../shared/ui/Motion'
import {s} from '../../shared/ui/styles'
import {motionMs} from '../../shared/ui/tokens'
import {Price} from './components/Price'
import {change,type ExploreProps} from './useExplore'

export function CatalogDock({gate,scroll,busy=false}:Pick<ExploreProps,'gate'|'scroll'>&{busy?:boolean}){
  const [asked,ask]=useState(false)
  useEffect(()=>{if(!busy)ask(false)},[busy])
  const view=useSelector((x:State)=>x.browse)
  const ids=useSelector((x:State)=>x.comparison.ids)
  const {result,page}=view
  const ordering=busy&&asked
  // The bar stays while an order is being checked, so the guest sees which button is working.
  if(busy&&!ordering||!view.ready||!result||view.dirty||Date.parse(result.expiresAt)<=Date.now())return null
  if(page==='results'&&ids.length){
    const eligible=canCompare(ids,result.items.map(x=>x.room.id),false)
    return <View style={s.dock}><Motion ms={motionMs.comparisonOrDraft} key={ids.length}>
      <Text style={s.label}>Đã chọn {ids.length} phòng · Tối đa 3</Text>
      <Action title={'So sánh · '+ids.length+'/3'} solid disabled={!eligible} onPress={()=>{
        if(eligible&&Date.parse(result.expiresAt)>Date.now())change({scroll:scroll.current,page:'compare',ready:false})
      }}/>
    </Motion></View>
  }
  const card=result.items.find(x=>x.room.id===view.roomId)
  if(page==='hotel'&&card){
    // The cheapest room of this hotel that meets the search.
    const best=result.items.filter(x=>x.room.hotelId===card.room.hotelId).reduce((a,b)=>b.price.totalVnd<a.price.totalVnd?b:a)
    return <View style={[s.dock,{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:9}]}>
      <View style={{flex:1}}><Text numberOfLines={1} style={s.label}>{best.room.name}</Text><Price price={best.price}/></View>
      <Action solid title="Xem phòng" onPress={()=>change({page:'room',roomId:best.room.id,ready:false})}/>
    </View>
  }
  const group=view.combos?.[0]
  if(page==='hotel'&&group){
    return <View style={[s.dock,{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:9}]}>
      <View style={{flex:1}}><Text numberOfLines={1} style={s.label}>{group.rooms.map(r=>r.quantity+' × '+r.room.name).join(' + ')}</Text><Text style={s.price}>{vnd(group.totalVnd)}</Text></View>
      <Action solid title={'Đặt '+group.roomCount+' phòng'} loading={ordering} disabled={ordering} onPress={()=>{ask(true);gate('quote',group.rooms.map(r=>r.room.id),picks(group))}}/>
    </View>
  }
  if(page!=='room'||!card)return null
  // The price read when the page opened wins over the one from the list.
  const fresh=view.offer?.roomId===card.room.id?view.offer:undefined
  if(fresh&&!fresh.price)return <View style={s.dock}><Text accessibilityRole="alert" style={s.bad}>Hết phòng cho kỳ này</Text></View>
  const price=fresh?.price??card.price
  return <View style={s.dock}>
    <Price big price={price}/>
    <View style={s.row}>
      <Action outline title="Lưu kỳ nghỉ" disabled={ordering} onPress={()=>gate('save')}/>
      <Action title={ordering?'Đang kiểm tra…':'Đặt ngay'} label="Đặt ngay" loading={ordering} solid onPress={()=>{ask(true);gate('quote')}}/>
    </View>
  </View>
}
