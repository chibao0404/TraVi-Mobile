import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Pressable,ScrollView,Text,useWindowDimensions,View} from 'react-native'
import {roomFor} from '../../../domain/beds'
import {vnd} from '../../../core/i18n/vi'
import {imageSource} from '../../../core/server'
import {picks,type Room,type RoomPick} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {facilityIcon} from '../../../shared/ui/facility-icon'
import {attr} from '../../../shared/ui/labels'
import {catalogImage} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {SaleTag} from '../../flash-sale/SaleTag'
import {comboText,type StayCard} from '../stay-card'
import {frame,label,row} from './presentation.styles'

type Card=StayCard
function fact(room:Room,key:string){
 const a=room.attributes.find(x=>x.attribute===key)
 return a?.provenance!=='CATALOG_VERIFIED'||a.value==null?'Chưa rõ':a.value?'Có':'Không'
}
type Fit={roomId:string,reasons:string[],misses:string[],/** What makes the hotel stand out. */highlights?:string[],stars?:number|null,cover?:{id:string,version:number,alt:string}|null}
/** Why this room was suggested, and what it does not meet. */
function Why({fit}:{fit?:Fit}){
 if(!fit)return null
 return <View style={{gap:5}}>
  {[...[...fit.reasons,...fit.highlights??[]].map(text=>[text,true] as const),...fit.misses.map(text=>[text,false] as const)].map(([text,good])=><View key={text} style={{flexDirection:'row',alignItems:'center',gap:7}}>
   <Icon name={good?facilityIcon(text):'alert-circle-outline'} size={17} color={good?c.brand:c.textSecondary}/>
   <Text style={[s.note,{flex:1},good&&{color:c.textPrimary}]}>{text}</Text>
  </View>)}
 </View>
}
export type Paid={campaignId:string,card:Card,fit?:Fit}
const paidFrame={borderColor:c.brand,borderWidth:1.5,backgroundColor:c.brandTint} as const
function PaidTag(){
 return <View style={{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:3,backgroundColor:c.brand,borderRadius:6,paddingHorizontal:5,paddingVertical:2}}>
  <Icon name="bullhorn-variant-outline" size={11} color={c.canvas}/><Text style={{fontSize:11,fontWeight:'700',color:c.canvas}}>Được tài trợ</Text>
 </View>
}
const small={fontSize:12,lineHeight:16,color:c.textSecondary} as const
/** Several hotels side by side, small enough to compare two at once. The photo and text open the details. */
function Strip({cards,fits,can,go,width,paid,plan}:{/** The hotel of the itinerary. */plan?:string,paid:Set<string>,cards:Card[],fits:Fit[],can:(type:string,id:string)=>boolean,go:(id:string,quote:boolean,rooms?:RoomPick[])=>void,width:number}){
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,alignItems:'stretch'}}>
  {cards.map(({room,price,hotelName,combo})=>{
   const fit=fits.find(f=>f.roomId===room.id),img=fit?.cover??catalogImage(room),details=!combo&&can('OPEN_ROOM',room.id),quote=can('REVIEW_QUOTE',room.id),nights=price.nights?.length||1
   const miss=fit?.misses.slice(0,1)??[]
   // Four short lines at most: what the guest asked for, then what stands out, then what is not met.
   const why=[...[...fit?.reasons.slice(0,2)??[],...fit?.highlights??[]].slice(0,4-miss.length).map(text=>({text,good:true})),...miss.map(text=>({text,good:false}))]
   return <View key={room.id} style={[frame,{width,padding:7,gap:5,borderRadius:12},paid.has(room.id)&&paidFrame]}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Chi tiết '+hotelName} disabled={!details} onPress={()=>go(room.id,false)} style={({pressed})=>({flex:1,gap:3,opacity:pressed?0.75:1})}>
     <View>
      {img&&<Image accessibilityLabel={img.alt} source={imageSource(img.id,img.version)} style={{width:'100%',height:74,borderRadius:8}}/>}
      {plan===room.id&&<Text style={[small,img&&{position:'absolute',bottom:4,left:4},{alignSelf:'flex-start',color:c.textPrimary,fontWeight:'700',backgroundColor:c.canvas,borderRadius:6,overflow:'hidden',paddingHorizontal:5,paddingVertical:1}]}>Trong lịch trình</Text>}
      {paid.has(room.id)&&<View style={img?{position:'absolute',top:4,left:4}:{}}><PaidTag/></View>}
     </View>
     <Text numberOfLines={1} style={[label,{fontSize:13}]}>{hotelName}</Text>
     {!!fit?.stars&&<View accessible accessibilityLabel={'Khách sạn '+fit.stars+' sao'} style={{flexDirection:'row'}}>{Array.from({length:fit.stars},(_,i)=><Icon key={i} name="star" size={11} color={c.brand}/>)}</View>}
     <Text numberOfLines={1} style={small}>{comboText(combo)||room.name}</Text>
     {why.map(({text,good})=><View key={text} style={{flexDirection:'row',alignItems:'center',gap:4}}>
      <Icon name={good?facilityIcon(text):'alert-circle-outline'} size={13} color={good?c.brand:c.textSecondary}/><Text numberOfLines={1} style={[small,{flex:1},good&&{color:c.textPrimary}]}>{text}</Text></View>)}
    </Pressable>
    <SaleTag sale={price.flashSale} nights={nights}/>
    <Text numberOfLines={1} style={small}><Text style={{fontSize:14,fontWeight:'700',color:c.brand}}>{vnd(price.totalVnd)}</Text>{' / '+nights+' đêm'}</Text>
    {quote&&<Action small title="Đặt ngay" label={'Đặt ngay '+hotelName} solid onPress={()=>combo?go(room.id,true,picks(combo)):go(room.id,true)}/>}
   </View>
  })}
 </ScrollView>
}
/** Paid hotels come first, always labelled. A hotel that is also a normal result shows once. */
export function Cards({cards:results,ads=[],response,question,can:allowed,go:open,dates,live=true,tapped}:{ads?:Paid[],live?:boolean,tapped?:(campaignId:string)=>void,cards:Card[],response:any,question:string,can:(type:string,id:string)=>boolean,go:(id:string,quote:boolean,rooms?:RoomPick[])=>void,dates:string}){
 const paid=new Set(ads.map(a=>a.card.room.id)),hotels=new Set(ads.map(a=>a.card.hotelName))
 const cards=[...ads.map(a=>a.card),...results.filter(x=>!hotels.has(x.hotelName))]
 const fits:Fit[]=[...ads.flatMap(a=>a.fit??[]),...response.fit??[]]
 const can=(type:string,id:string)=>paid.has(id)?live:allowed(type,id)
 const go:typeof open=(id,quote,rooms)=>{const ad=ads.find(a=>a.card.room.id===id);if(ad)tapped?.(ad.campaignId);open(id,quote,rooms)}
 const {width,fontScale}=useWindowDimensions()
 const compare=!ads.length&&cards.length===2&&response.evidence.some((e:any)=>e.kind==='POLICY')
 const preview=response.evidence.some((e:any)=>e.kind==='PRICE_PREVIEW')
 const compact=cards.length===1&&!ads.length&&!preview&&!response.fit&&/bàn|ban lam|wi-?fi|tiện nghi|tien nghi|chính sách|chinh sach/i.test(question)
 const stack=width<320||fontScale>1.2
 // Two short buttons still fit side by side at sizes where the photo and text no longer do.
 const wide=fontScale>1.6
 if(!cards.length)return null
 if(!compare&&!preview&&!compact&&(response.fit||ads.length||response.trip)&&fontScale<=1.2)return <Strip plan={response.trip?results[0]?.room.id:undefined} paid={paid} cards={cards} fits={fits} can={can} go={go} width={Math.min(170,Math.max(140,Math.round(width*.43)))}/>
 return <View style={{gap:8}}>
  <View style={compare?frame:{gap:9}}>
   <View style={{flexDirection:compare&&!stack?'row':'column',gap:9,alignItems:'stretch'}}>
   {cards.map(({room,price,hotelName,combo})=>{
    const img=catalogImage(room)
    const policy=response.evidence.find((e:any)=>e.kind==='POLICY'&&e.resourceId===room.id)
    const details=!combo&&can('OPEN_ROOM',room.id),quote=can('REVIEW_QUOTE',room.id)
    return <View key={room.id} style={compare?{gap:8,flex:stack?undefined:1}:[frame,paid.has(room.id)&&paidFrame]}>
     <View style={[row,(compare||stack)&&{flexDirection:'column',alignItems:'stretch'}]}>
      {img&&<Image accessibilityLabel={img.alt} source={imageSource(img.id,img.version)} style={{width:compare||stack?'100%':88,height:compare?83:74,borderRadius:10}}/>}
      <View style={{gap:4,flex:compare||stack?undefined:1}}>
       {paid.has(room.id)&&<PaidTag/>}
       <Text style={label}>{comboText(combo)||room.name}</Text><Text style={s.note}>{hotelName}{combo?' · '+combo.roomCount+' phòng, '+combo.guests+' khách':''}</Text>
       {!combo&&!compact&&<Text style={s.note}>{roomFor(room)}</Text>}
       {!compact&&<SaleTag sale={price.flashSale} nights={price.nights?.length||1}/>}
       {!compact&&!preview&&<Text style={[label,{fontWeight:'700'}]}>{vnd(price.totalVnd)}</Text>}
       {!compact&&!compare&&!preview&&<Text style={s.note}>Toàn kỳ · Chưa giữ phòng</Text>}
      </View>
     </View>
     {!compare&&!preview&&<Why fit={fits.find(f=>f.roomId===room.id)}/>}
     {(compact||compare)&&(['desk','wifi'] as const).map(k=><View key={k} style={{gap:3,borderTopWidth:1,borderColor:c.divider,paddingTop:7}}>
       <Text style={s.note}>{attr[k]}</Text><Text style={[s.label,fact(room,k)==='Có'&&{color:c.success}]}>{fact(room,k)}</Text></View>)}
     {compare&&<View style={{gap:4}}><Text style={s.note}>Chính sách hủy</Text><Text style={s.note}>{policy?.excerpt||'Chưa rõ'}</Text></View>}
     {preview&&<><Text style={s.label}>{dates}</Text><Text style={s.note}>Tổng toàn kỳ</Text><Text style={s.price}>{vnd(price.totalVnd)}</Text><Text style={s.note}>Chưa giữ phòng · Giá được kiểm tra lại</Text></>}
     {(details||quote)&&<View style={{gap:8,flexDirection:wide||compact||compare?'column':'row'}}>
       {details&&!preview&&<View style={wide||compact||compare?{}:{flex:1}}><Action small={!compact&&!compare} title={compare?'Xem '+room.name:compact?'Xem chi tiết phòng':'Chi tiết'} outline onPress={()=>go(room.id,false)}/></View>}
       {quote&&!compact&&!compare&&<View style={wide?{}:{flex:1.5}}><Action small title={combo?'Đặt '+combo.roomCount+' phòng ngay':'Đặt phòng ngay'} solid onPress={()=>combo?go(room.id,true,picks(combo)):go(room.id,true)}/></View>}
     </View>}
    </View>
   })}
   </View>
  </View>
 </View>
}
