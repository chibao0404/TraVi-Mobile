import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Pressable,Text,View} from 'react-native'
import {useEffect,useState} from 'react'
import {rememberPlaces} from '../../core/places'
import {session} from '../../core/session/native'
import {type Place,placesSchema} from '../../domain/catalog'
import {Action} from '../ui/Action'
import {s} from '../ui/styles'
import {c} from '../ui/tokens'
import type {Form} from './search-form'

const kinds:Record<Place['kind'],[MaterialDesignIconsIconName,string]>={CITY:['city-variant-outline','Thành phố'],ATTRACTION:['map-marker-outline','Điểm tham quan'],
  HOTEL:['bed-outline','Khách sạn'],RESTAURANT:['silverware-fork-knife','Nhà hàng']}
/** A city searches the whole city. Any other place also becomes the point to stay close to, and a hotel is opened itself. */
export function around(form:Form,place:Place):Form{
  const {near:_,hotel:__,...rest}=form,{latitude,longitude,name:label}=place
  rememberPlaces([{id:place.locationId,label:place.locationLabel}])
  return {...rest,locationId:place.locationId,label:place.locationLabel,...(place.kind==='CITY'?{}:{near:{latitude,longitude,label}}),...(place.kind==='HOTEL'?{hotel:{id:place.id,name:label,...(place.sale?{sale:place.sale}:{})}}:{})}
}
/** Suggestions while typing. Picking one applies it at once. */
export function PlaceResults({query,pick}:{query:string,pick:(place:Place)=>void}){
  const [found,set]=useState<{query:string,items:Place[]|null}>(),[retry,again]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    // Waits for a short pause, so one word is one request.
    const timer=setTimeout(()=>void session.port.send('places?q='+encodeURIComponent(query.slice(0,80)),'GET',undefined,{},controller.signal).then(async r=>{
      if(!r.ok)throw Error()
      const {items}=placesSchema.parse((await r.json()).data)
      if(!controller.signal.aborted)set({query,items})
    }).catch(()=>{if(!controller.signal.aborted)set({query,items:null})}),250)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[query,retry])
  // The last list stays while the next one loads, so typing does not flicker.
  if(!found)return <Text accessibilityLiveRegion="polite" style={s.note}>Đang tìm…</Text>
  if(!found.items)return <Action outline icon="refresh" title="Chưa tìm được địa điểm · Thử lại" onPress={()=>{set(undefined);again(retry+1)}}/>
  if(!found.items.length)return <Text style={s.note}>Chưa có địa điểm nào khớp “{found.query}”.</Text>
  return <View>{found.items.map(place=>{
    const [icon,kind]=kinds[place.kind],where=place.address?.includes(place.locationLabel)?place.address:[place.address,place.locationLabel].filter(Boolean).join(', ')
    const detail=place.kind==='CITY'?kind:kind+' · '+where
    return <Pressable key={place.kind+place.id} accessibilityRole="button" accessibilityLabel={place.name+', '+detail+(place.sale?', Flash Sale giảm '+place.sale.percentOff+' phần trăm':'')} onPress={()=>pick(place)}
      style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:9,minHeight:50,paddingVertical:8,borderBottomWidth:1,borderColor:c.divider,opacity:pressed?.6:1})}>
      <Icon name={icon} size={20} color={c.brand}/>
      <View style={{flex:1}}><Text style={s.label}>{place.name}</Text><Text numberOfLines={1} style={s.note}>{detail}</Text>
        {place.sale&&<Text numberOfLines={1} style={[s.note,{color:c.brand,fontWeight:'700'}]}>Flash Sale −{place.sale.percentOff}% · {place.sale.roomName}</Text>}</View>
    </Pressable>
  })}</View>
}
