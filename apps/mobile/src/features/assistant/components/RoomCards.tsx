import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Text,useWindowDimensions,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {imageSource} from '../../../core/server'
import {picks,type Room,type RoomPick} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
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
type Fit={roomId:string,reasons:string[],misses:string[]}
/** Why this room was suggested, and what it does not meet. */
function Why({fit}:{fit?:Fit}){
 if(!fit)return null
 return <View style={{gap:5}}>
  {[...fit.reasons.map(text=>[text,true] as const),...fit.misses.map(text=>[text,false] as const)].map(([text,good])=><View key={text} style={{flexDirection:'row',alignItems:'center',gap:7}}>
   <Icon name={good?'check-circle-outline':'alert-circle-outline'} size={17} color={good?c.success:c.textSecondary}/>
   <Text style={[s.note,{flex:1},good&&{color:c.textPrimary}]}>{text}</Text>
  </View>)}
 </View>
}
export function Cards({cards,response,question,can,go,dates,paid=false}:{paid?:boolean,cards:Card[],response:any,question:string,can:(type:string,id:string)=>boolean,go:(id:string,quote:boolean,rooms?:RoomPick[])=>void,dates:string}){
 const {width,fontScale}=useWindowDimensions()
 const compare=cards.length===2&&response.evidence.some((e:any)=>e.kind==='POLICY')
 const preview=response.evidence.some((e:any)=>e.kind==='PRICE_PREVIEW')
 const compact=cards.length===1&&!preview&&!response.fit&&/bàn|ban lam|wi-?fi|tiện nghi|tien nghi|chính sách|chinh sach/i.test(question)
 const stack=width<350||fontScale>1.2
 if(!cards.length)return null
 return <View style={{gap:10}}>
  <View style={compare?frame:{gap:12}}>
   <View style={{flexDirection:compare&&!stack?'row':'column',gap:12,alignItems:'stretch'}}>
   {cards.map(({room,price,hotelName,combo})=>{
    const img=catalogImage(room)
    const policy=response.evidence.find((e:any)=>e.kind==='POLICY'&&e.resourceId===room.id)
    const details=!combo&&can('OPEN_ROOM',room.id),quote=can('REVIEW_QUOTE',room.id)
    return <View key={room.id} style={compare?{gap:8,flex:stack?undefined:1}:frame}>
     <View style={[row,(compare||stack)&&{flexDirection:'column',alignItems:'stretch'}]}>
      {img&&<Image accessibilityLabel={img.alt} source={imageSource(img.id,img.version)} style={{width:compare||stack?'100%':88,height:compare?83:74,borderRadius:10}}/>}
      <View style={{gap:4,flex:compare||stack?undefined:1}}>
       {paid&&<Text style={{alignSelf:'flex-start',fontSize:13,fontWeight:'700',color:c.textPrimary,backgroundColor:c.surfaceSubtle,borderRadius:8,overflow:'hidden',paddingHorizontal:8,paddingVertical:3}}>Được tài trợ</Text>}
       <Text style={label}>{comboText(combo)||room.name}</Text><Text style={s.note}>{hotelName}{combo?' · '+combo.roomCount+' phòng, '+combo.guests+' khách':''}</Text>
       {!compact&&<SaleTag sale={price.flashSale} nights={price.nights?.length||1}/>}
       {!compact&&!preview&&<Text style={[label,{fontWeight:'700'}]}>{vnd(price.totalVnd)}</Text>}
       {!compact&&!compare&&!preview&&<Text style={s.note}>Toàn kỳ · Chưa giữ phòng</Text>}
      </View>
     </View>
     {!compare&&!preview&&<Why fit={response.fit?.find((f:Fit)=>f.roomId===room.id)}/>}
     {(compact||compare)&&(['desk','wifi'] as const).map(k=><View key={k} style={{gap:3,borderTopWidth:1,borderColor:c.divider,paddingTop:7}}>
       <Text style={s.note}>{attr[k]}</Text><Text style={[s.label,fact(room,k)==='Có'&&{color:c.success}]}>{fact(room,k)}</Text></View>)}
     {compare&&<View style={{gap:4}}><Text style={s.note}>Chính sách hủy</Text><Text style={s.note}>{policy?.excerpt||'Chưa rõ'}</Text></View>}
     {preview&&<><Text style={s.label}>{dates}</Text><Text style={s.note}>Tổng toàn kỳ</Text><Text style={s.price}>{vnd(price.totalVnd)}</Text><Text style={s.note}>Chưa giữ phòng · Giá được kiểm tra lại</Text></>}
     {(details||quote)&&<View style={{gap:8,flexDirection:stack||compact||compare?'column':'row'}}>
       {details&&!preview&&<View style={stack||compact||compare?{}:{flex:1}}><Action title={compare?'Xem '+room.name:compact?'Xem chi tiết phòng':'Chi tiết'} outline onPress={()=>go(room.id,false)}/></View>}
       {quote&&!compact&&!compare&&<View style={stack?{}:{flex:1.35}}><Action title={combo?'Đặt '+combo.roomCount+' phòng này':'Đặt phòng này'} solid onPress={()=>combo?go(room.id,true,picks(combo)):go(room.id,true)}/></View>}
     </View>}
    </View>
   })}
   </View>
  </View>
 </View>
}
/** Paid placement. Always labelled, always apart from the ranked results. */
export function SponsoredCard({card,open,dates}:{card:Card,open:(quote:boolean,rooms?:RoomPick[])=>void,dates:string}){
 return <View style={{gap:8}}>
  <Text style={s.note}>Quảng cáo · Vẫn hợp nhu cầu của bạn</Text>
  <Cards paid cards={[card]} response={{evidence:[]}} question="" can={()=>true} go={(_,quote,rooms)=>open(quote,rooms)} dates={dates}/>
 </View>
}
