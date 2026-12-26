import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Image,Linking,Pressable,StyleSheet,Text,View} from 'react-native'
import {localDate,vnd} from '../../../core/i18n/vi'
import {imageSource} from '../../../core/server'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {forecastFrom} from '../../../domain/weather'
import {type Alternative,HotelChoice} from './HotelChoice'

type Place={id:string,name:string,address:string,latitude:number|null,longitude:number|null,priceMinVnd:number|null,priceMaxVnd:number|null,images:{id:string,alt:string}[]}
type Item={kind:'CHECK_IN'|'CHECK_OUT'|'ATTRACTION'|'MEAL',start:string,end:string,travelMinutes:number|null,distanceKm:number|null,place:Place|null,reasons:string[],notes:string[]}
export type ChatTrip={note:string|null,alternatives?:Alternative[],choosing?:boolean,plan:{checkIn?:string,days:{date:string,rainProbabilityPct:number|null,items:Item[]}[],lodging:{hotelName:string}|null,warnings:string[],
  weather:{source:string,status?:string},costs:{lodgingVnd:number|null,extraMinVnd:number,extraMaxVnd:number,unknownPrices:number,budgetTotalVnd:number|null}}}
const icon:Record<Item['kind'],MaterialDesignIconsIconName>={CHECK_IN:'login',CHECK_OUT:'logout',ATTRACTION:'map-marker-outline',MEAL:'silverware-fork-knife'}
const reasons:Record<string,string>={REQUESTED:'Bạn muốn đến',INTEREST:'Hợp sở thích',POPULAR:'Nổi tiếng',NEARBY:'Gần đó',INDOOR_RAIN:'Trong nhà, hợp ngày mưa'}
const notes:Record<string,string>={RAIN:'Có thể mưa',HOURS_UNKNOWN:'Chưa rõ giờ mở cửa',PRICE_UNKNOWN:'Chưa rõ giá vé'}
const warnings:Record<string,string>={NO_ROOM:'Chưa có phòng hợp nhu cầu.',BUDGET_EXCEEDED:'Chi phí ước tính vượt ngân sách.',BUDGET_TIGHT:'Ngân sách hơi sát nếu chi ở mức cao.',
  WEATHER_LIMITED:'Chưa đủ dự báo thời tiết cho cả chuyến.',FEW_PLACES:'Có ngày chưa xếp được điểm tham quan.'}
/** A trip further away than the forecast is not missing data, so say when it will be there. */
const warning=(key:string,plan:ChatTrip['plan'])=>key==='WEATHER_LIMITED'&&plan.weather.status==='OUT_OF_RANGE'&&plan.checkIn?
  'Còn hơn 15 ngày nên chưa có dự báo thời tiết. Từ '+localDate(forecastFrom(plan.checkIn)).slice(0,5)+' sẽ có dự báo cho chuyến này.':warnings[key]
const range=(a:number,b:number)=>a===b?vnd(a):vnd(a)+' – '+vnd(b)
const title=(i:Item,hotel?:string)=>i.kind==='CHECK_IN'?'Nhận phòng'+(hotel?' · '+hotel:''):i.kind==='CHECK_OUT'?'Trả phòng':i.kind==='MEAL'?'Ăn uống · '+i.place?.name:i.place?.name??''
const cost=(p:Place)=>p.priceMinVnd===null||p.priceMaxVnd===null?'':p.priceMaxVnd===0?'Miễn phí':'Khoảng '+range(p.priceMinVnd,p.priceMaxVnd)+'/người'
const weekday=(date:string)=>['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][new Date(date).getUTCDay()]
export const tripLines=({plan}:ChatTrip)=>plan.days.flatMap((d,n)=>['Ngày '+(n+1)+' · '+localDate(d.date),...d.items.map(i=>i.start+' '+title(i,plan.lodging?.hotelName))])
function openMap({name,address,latitude,longitude}:Place){
  const query=latitude===null||longitude===null?name+', '+address:latitude+','+longitude
  void Linking.openURL('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)).catch(()=>{})
}
function Tool({icon,label,onPress,disabled}:{icon:MaterialDesignIconsIconName,label:string,onPress:()=>void,disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.tool,{opacity:disabled?.4:pressed?.6:1}]}><Icon name={icon} size={21} color={c.brand}/></Pressable>
}
/** The itinerary only suggests. The hotel is the single bookable part and keeps its own card. */
export function Trip({trip,change}:{trip:ChatTrip,change?:(text:string)=>void}){
  const {plan}=trip,{costs}=plan
  // Choosing sits on top when the guest asked for it, because the itinerary below is long.
  const hotels=plan.lodging&&trip.alternatives&&<HotelChoice items={trip.alternatives} current={plan.lodging.hotelName} opened={!!trip.choosing}
    pick={change&&(name=>change('Chọn '+name+' cho lịch trình'))}/>
  return <View style={{gap:12}}>
    {trip.choosing&&hotels}
    {plan.days.map((day,n)=><View key={day.date} style={styles.day}>
      <View style={s.row}>
        <Text accessibilityRole="header" style={s.name}>Ngày {n+1}</Text>
        <Text style={s.note}>{weekday(day.date)}, {localDate(day.date).slice(0,5)}{day.rainProbabilityPct===null?'':' · Mưa '+day.rainProbabilityPct+'%'}</Text>
      </View>
      {day.items.map((item,k)=>{
        const {place}=item,photo=place?.images[0]
        const facts=[item.travelMinutes?'Đi khoảng '+item.travelMinutes+' phút':'',place?cost(place):''].filter(Boolean).join(' · ')
        const why=item.reasons.map(r=>reasons[r]).filter(Boolean).slice(0,2).join(' · '),care=item.notes.map(r=>notes[r]).filter(Boolean).join(' · ')
        return <View key={k} style={styles.item}>
          <Text style={styles.time}>{item.start}</Text>
          {photo?<Image accessibilityLabel={photo.alt} source={imageSource(photo.id)} style={styles.photo}/>:
            <View style={[styles.photo,styles.blank]}><Icon name={icon[item.kind]} size={22} color={c.brand}/></View>}
          <View style={{flex:1,gap:2}}>
            <Text style={s.label}>{title(item,plan.lodging?.hotelName)}</Text>
            {!!facts&&<Text style={styles.small}>{facts}</Text>}
            {!!why&&<Text style={[styles.small,{color:c.success}]}>{why}</Text>}
            {!!care&&<Text style={styles.small}>{care}</Text>}
            {place&&<View style={{flexDirection:'row',gap:4,marginLeft:-12}}>
              <Tool icon="map-outline" label={'Mở bản đồ '+place.name} onPress={()=>openMap(place)}/>
              <Tool icon="swap-horizontal" label={'Đổi '+place.name} disabled={!change} onPress={()=>change?.('Bỏ '+place.name+' khỏi lịch trình')}/>
            </View>}
          </View>
        </View>
      })}
    </View>)}
    <View style={styles.day}>
      <Text style={s.label}>Chi phí ước tính</Text>
      {costs.lodgingVnd!==null&&<View style={s.row}><Text style={s.note}>Tiền phòng</Text><Text style={s.label}>{vnd(costs.lodgingVnd)}</Text></View>}
      <View style={s.row}><Text style={s.note}>Ăn uống và vé</Text><Text style={s.label}>{range(costs.extraMinVnd,costs.extraMaxVnd)}</Text></View>
      {costs.unknownPrices>0&&<Text style={styles.small}>Chưa tính {costs.unknownPrices} nơi chưa rõ giá.</Text>}
      {plan.warnings.map(w=>warnings[w]&&<Text key={w} style={styles.small}>{warning(w,plan)}</Text>)}
    </View>
    <Text style={styles.small}>Điểm tham quan và quán ăn chỉ là gợi ý, TraVi không đặt giúp. Bạn nên kiểm tra lại giờ và giá trước khi đi.</Text>
    {!trip.choosing&&hotels}
    {change&&plan.lodging&&!trip.alternatives&&<Action outline icon="bed-outline" title="Đổi khách sạn" onPress={()=>change('Đổi khách sạn khác cho lịch trình')}/>}
  </View>
}
const styles=StyleSheet.create({
  day:{borderWidth:1,borderColor:c.divider,borderRadius:18,padding:14,gap:10,backgroundColor:c.canvas},
  item:{flexDirection:'row',gap:10,borderTopWidth:1,borderColor:c.divider,paddingTop:10},
  time:{width:44,fontSize:14,fontWeight:'600',color:c.textSecondary,fontVariant:['tabular-nums']},
  photo:{width:64,height:64,borderRadius:12},
  blank:{alignItems:'center',justifyContent:'center',backgroundColor:c.brandTint},
  small:{fontSize:14,lineHeight:20,color:c.textSecondary},
  tool:{width:48,height:48,alignItems:'center',justifyContent:'center'}
})
