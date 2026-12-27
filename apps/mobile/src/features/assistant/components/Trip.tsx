import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Image,Linking,Pressable,StyleSheet,Text,View} from 'react-native'
import type {ReactNode} from 'react'
import {localDate} from '../../../core/i18n/vi'
import {imageSource} from '../../../core/server'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {itemCare,itemFacts,itemTitle,itemWhy,mapUrl,type TripItem,type TripPlace,type TripPlan,tripWarning,weekday} from '../../../domain/trip'
import {CostLines} from '../../trips/CostLines'
import {type Alternative,HotelChoice} from './HotelChoice'

export type ChatTrip={note:string|null,alternatives?:Alternative[],choosing?:boolean,plan:TripPlan}
const icon:Record<TripItem['kind'],MaterialDesignIconsIconName>={CHECK_IN:'login',CHECK_OUT:'logout',ATTRACTION:'map-marker-outline',MEAL:'silverware-fork-knife'}
const openMap=(place:TripPlace)=>void Linking.openURL(mapUrl(place)).catch(()=>{})
function Tool({icon,label,onPress,disabled}:{icon:MaterialDesignIconsIconName,label:string,onPress:()=>void,disabled?:boolean}){
  return <Pressable hitSlop={6} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.tool,{opacity:disabled?.4:pressed?.6:1}]}><Icon name={icon} size={18} color={c.brand}/></Pressable>
}
/** The itinerary only suggests. The hotel is the single bookable part and keeps its own card. */
export function Trip({trip,change,save}:{trip:ChatTrip,change?:(text:string)=>void,save?:ReactNode}){
  const {plan}=trip,{costs}=plan
  // Choosing sits on top when the guest asked for it, because the itinerary below is long.
  const hotels=plan.lodging&&trip.alternatives&&<HotelChoice items={trip.alternatives} current={plan.lodging.hotelName} opened={!!trip.choosing}
    pick={change&&(name=>change('Chọn '+name+' cho lịch trình'))}/>
  return <View style={{gap:9}}>
    {save}
    {trip.choosing&&hotels}
    {plan.days.map((day,n)=><View key={day.date} style={styles.day}>
      <View style={s.row}>
        <Text accessibilityRole="header" style={s.name}>Ngày {n+1}</Text>
        <Text style={s.note}>{weekday(day.date)}, {localDate(day.date).slice(0,5)}{day.rainProbabilityPct===null?'':' · Mưa '+day.rainProbabilityPct+'%'}</Text>
      </View>
      {day.items.map((item,k)=>{
        const {place}=item,photo=place?.images[0]
        const facts=itemFacts(item),why=itemWhy(item),care=itemCare(item)
        return <View key={k} style={styles.item}>
          <Text style={styles.time}>{item.start}</Text>
          {photo?<Image resizeMethod="resize" accessibilityLabel={photo.alt} source={imageSource(photo.id)} style={styles.photo}/>:
            <View style={[styles.photo,styles.blank]}><Icon name={icon[item.kind]} size={19} color={c.brand}/></View>}
          <View style={{flex:1,gap:2}}>
            <Text style={s.label}>{itemTitle(item,plan.lodging?.hotelName)}</Text>
            {!!facts&&<Text style={styles.small}>{facts}</Text>}
            {!!why&&<Text style={[styles.small,{color:c.success}]}>{why}</Text>}
            {!!care&&<Text style={styles.small}>{care}</Text>}
            {place&&<View style={{flexDirection:'row',gap:4,marginLeft:-8}}>
              <Tool icon="map-outline" label={'Mở bản đồ '+place.name} onPress={()=>openMap(place)}/>
              <Tool icon="swap-horizontal" label={'Đổi '+place.name} disabled={!change} onPress={()=>change?.('Bỏ '+place.name+' khỏi lịch trình')}/>
            </View>}
          </View>
        </View>
      })}
    </View>)}
    <View style={styles.day}>
      <Text style={s.label}>Chi phí ước tính</Text>
      <CostLines costs={costs}/>
      {costs.unknownPrices>0&&<Text style={styles.small}>Chưa tính {costs.unknownPrices} nơi chưa rõ giá.</Text>}
      {plan.warnings.map(w=>tripWarning(w,plan)&&<Text key={w} style={styles.small}>{tripWarning(w,plan)}</Text>)}
    </View>
    <Text style={styles.small}>Điểm tham quan và quán ăn chỉ là gợi ý, TraVi không đặt giúp. Bạn nên kiểm tra lại giờ và giá trước khi đi.</Text>
    {!trip.choosing&&hotels}
    {change&&plan.lodging&&!trip.alternatives&&<Action outline icon="bed-outline" title="Đổi khách sạn" onPress={()=>change('Đổi khách sạn khác cho lịch trình')}/>}
  </View>
}
const styles=StyleSheet.create({
  day:{borderWidth:1,borderColor:c.divider,borderRadius:18,padding:10,gap:8,backgroundColor:c.canvas},
  item:{flexDirection:'row',gap:8,borderTopWidth:1,borderColor:c.divider,paddingTop:8},
  time:{width:40,fontSize:13,fontWeight:'600',color:c.textSecondary,fontVariant:['tabular-nums']},
  photo:{width:52,height:52,borderRadius:12},
  blank:{alignItems:'center',justifyContent:'center',backgroundColor:c.brandTint},
  small:{fontSize:13,lineHeight:18,color:c.textSecondary},
  tool:{width:36,height:36,alignItems:'center',justifyContent:'center'}
})
