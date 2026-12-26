import React from 'react'
import {View,Text,Pressable,Image,useWindowDimensions} from 'react-native'
import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Action,c,s,catalogImage,photos,attr} from '../sl02/ui'
import {localDate,vnd} from '../sl01/vi'
import {placeName} from '../sl01/places'
import type {Context} from '../sl01/session'
import type {Room} from '../sl02/model'
type Criteria=Context['criteria']
const row={flexDirection:'row' as const,alignItems:'center' as const,gap:10}
const frame={borderWidth:1,borderColor:c.divider,borderRadius:14,padding:13,gap:10,backgroundColor:c.canvas}
const label={fontSize:16,color:c.textPrimary,fontWeight:'600' as const}
export const period=(x:Criteria)=>{
 const a=x.checkIn,b=x.checkOut
 if(!a||!b)return a?'Từ '+localDate(a):'Chưa chọn ngày'
 return a.slice(0,7)===b.slice(0,7)?a.slice(-2)+'–'+localDate(b).slice(0,5):localDate(a)+' – '+localDate(b)
}
export function meta(x?:Criteria|null){
 return [x?.locationId?placeName(x.locationId):null,x?period(x):'Chưa chọn ngày',x?.guests?x.guests+' khách':null].filter(Boolean).join(' · ')
}
export const status:Record<string,string>={CONFIRMED:'Đã xác nhận đặt phòng',PENDING:'Đang chờ xác nhận',CANCELLED:'Đã hủy',REJECTED:'Đã từ chối'}
export function Source({title,detail,extra,choose,selected,confirmed}:{title:string,detail:string,extra?:string,choose:()=>void,selected?:boolean,confirmed?:boolean}){
 const picker=selected!==undefined
 return <Pressable accessibilityRole={picker?'radio':'button'} accessibilityState={picker?{selected,checked:selected}:{}}
   accessibilityLabel={picker?title:'Đổi ngữ cảnh'} accessibilityHint={[title,detail,extra].filter(Boolean).join('. ')}
   onPress={choose} style={({pressed})=>[frame,row,{minHeight:52,padding:14,backgroundColor:selected||pressed?c.brandTint:picker?c.canvas:c.surfaceSubtle,
    borderColor:selected?c.brand:picker?c.divider:c.surfaceSubtle}]}>
   <Icon name={picker?selected?'check-circle-outline':'radiobox-blank':'map-marker-outline'} size={23} color={selected?c.brand:c.textSecondary}/>
   <View style={{flex:1,gap:4}}><Text style={label}>{title}</Text>
    <Text style={[s.note,confirmed&&{color:c.success}]}>{detail}</Text>
    {!!extra&&<Text style={s.note}>{extra}</Text>}
   </View>
   {!picker&&<Icon name="chevron-down" color={c.textSecondary} size={24}/>}
 </Pressable>
}
const suggestions:[MaterialDesignIconsIconName,string][]=[['magnify','Tìm phòng phù hợp ngân sách'],['tune-variant','Ưu tiên phòng có bàn làm việc'],['weather-rainy','Xem thời tiết kỳ lưu trú']]
export function Welcome({fill,booked}:{fill:(q:string)=>void,booked:boolean}){
 return <View style={{gap:12,paddingTop:12}}>
  <View style={{padding:11,borderRadius:14,alignSelf:'flex-start',backgroundColor:c.brandTint}}><Icon name="creation-outline" size={26} color={c.brand}/></View>
  <Text accessibilityRole="header" style={{fontSize:22,fontWeight:'700',color:c.textPrimary}}>{booked?'Anh muốn xem thông tin nào?':'Hôm nay anh muốn nghỉ ở đâu?'}</Text>
  <Text style={{color:c.textSecondary,fontSize:15,lineHeight:22,marginBottom:6}}>{booked?'Em có thể kiểm tra trạng thái đặt phòng và thời tiết theo ngày đã đặt.':'Em có thể giúp tìm phòng phù hợp, so sánh tiện nghi và xem thời tiết kỳ nghỉ.'}</Text>
  {suggestions.filter((_,i)=>!booked||i===2).map(([icon,q])=><Pressable key={q} accessibilityRole="button" accessibilityLabel={q} accessibilityHint="Điền câu hỏi, nhấn Gửi để tiếp tục" onPress={()=>fill(q)}
    style={({pressed})=>[frame,row,{minHeight:54,borderRadius:12,backgroundColor:pressed?c.surfaceSubtle:c.canvas}]}>
    <Icon name={icon} color={c.brand} size={22}/><Text style={[label,{flex:1,fontSize:15}]}>{q}</Text><Icon name="chevron-right" size={22} color={c.textSecondary}/>
  </Pressable>)}
 </View>
}
type Card={room:Room,hotelName:string,price:{totalVnd:number}}
function fact(room:Room,key:string){
 const a=room.attributes.find(x=>x.attribute===key)
 return a?.provenance!=='CATALOG_VERIFIED'||a.value==null?'Chưa rõ':a.value?'Có':'Không'
}
export function Cards({cards,response,question,can,go,dates}:{cards:Card[],response:any,question:string,can:(type:string,id:string)=>boolean,go:(id:string,quote:boolean)=>void,dates:string}){
 const {width,fontScale}=useWindowDimensions()
 const compare=cards.length===2&&response.evidence.some((e:any)=>e.kind==='POLICY')
 const preview=response.evidence.some((e:any)=>e.kind==='PRICE_PREVIEW')
 const compact=cards.length===1&&!preview&&/bàn|ban lam|wi-?fi|tiện nghi|tien nghi|chính sách|chinh sach/i.test(question)
 const stack=width<350||fontScale>1.2
 if(!cards.length)return null
 return <View style={{gap:10}}>
  <View style={compare?frame:{gap:12}}>
   <View style={{flexDirection:compare&&!stack?'row':'column',gap:12,alignItems:'stretch'}}>
   {cards.map(({room,price,hotelName})=>{
    const img=catalogImage(room)
    const policy=response.evidence.find((e:any)=>e.kind==='POLICY'&&e.resourceId===room.id)
    const details=can('OPEN_ROOM',room.id),quote=can('REVIEW_QUOTE',room.id)
    return <View key={room.id} style={compare?{gap:8,flex:stack?undefined:1}:frame}>
     <View style={[row,(compare||stack)&&{flexDirection:'column',alignItems:'stretch'}]}>
      {img&&<Image accessibilityLabel={img.alt} source={photos[img.id].source} style={{width:compare||stack?'100%':88,height:compare?83:74,borderRadius:10}}/>}
      <View style={{gap:4,flex:compare||stack?undefined:1}}>
       <Text style={label}>{room.name}</Text><Text style={s.note}>{hotelName}</Text>
       {!compact&&!preview&&<Text style={[label,{fontWeight:'700'}]}>{vnd(price.totalVnd)}</Text>}
       {!compact&&!compare&&!preview&&<Text style={s.note}>Toàn kỳ · Chưa giữ phòng</Text>}
      </View>
     </View>
     {(compact||compare)&&(['desk','wifi'] as const).map(k=><View key={k} style={{gap:3,borderTopWidth:1,borderColor:c.divider,paddingTop:7}}>
       <Text style={s.note}>{attr[k]}</Text><Text style={[s.label,fact(room,k)==='Có'&&{color:c.success}]}>{fact(room,k)}</Text></View>)}
     {compare&&<View style={{gap:4}}><Text style={s.note}>Chính sách hủy</Text><Text style={s.note}>{policy?.excerpt||'Chưa rõ'}</Text></View>}
     {preview&&<><Text style={s.label}>{dates}</Text><Text style={s.note}>Tổng tham khảo toàn kỳ</Text><Text style={s.price}>{vnd(price.totalVnd)}</Text><Text style={s.note}>Chưa giữ phòng · Giá được kiểm tra lại</Text></>}
     {(details||quote)&&<View style={{gap:8,flexDirection:stack||compact||compare?'column':'row'}}>
       {details&&!preview&&<View style={stack||compact||compare?{}:{flex:1}}><Action title={compare?'Xem '+room.name:compact?'Xem chi tiết phòng':'Chi tiết'} outline onPress={()=>go(room.id,false)}/></View>}
       {quote&&!compact&&!compare&&<View style={stack?{}:{flex:1.35}}><Action title="Xem báo giá" solid onPress={()=>go(room.id,true)}/></View>}
     </View>}
    </View>
   })}
   </View>
  </View>
  <Text style={s.note}>Nguồn · Danh mục phòng mô phỏng</Text>
 </View>
}
export function ForecastLine({line}:{line:string}){
 const [date,rain,code]=line.split(' · ')
 const n=code?Number(code):-1
 const [icon,title]:[MaterialDesignIconsIconName,string]=n===0?['weather-sunny','Trời quang']:n===1?['weather-partly-cloudy','Ít mây']:n===3?['weather-cloudy','Nhiều mây']:[61,63,65].includes(n)?['weather-rainy','Mưa']:['help-circle-outline','Chưa rõ']
 return <View style={[row,{flexWrap:'wrap',borderTopWidth:1,borderColor:c.divider,paddingVertical:8}]}>
  <Icon name={icon} size={21} color={c.textSecondary}/><Text style={s.note}>{localDate(date).slice(0,5)}</Text>
  <Text style={[s.note,{flexGrow:1}]}>{title}</Text><Text style={s.label}>{rain}</Text>
 </View>
}
export function Changes({a,b}:{a:Criteria,b:Criteria}){
 const lines=[['Ngày lưu trú',period(a),period(b)],['Số khách',String(a.guests),String(b.guests)],['Ngân sách toàn kỳ',a.budgetTotalVnd?vnd(a.budgetTotalVnd):'Chưa đặt',b.budgetTotalVnd?vnd(b.budgetTotalVnd):'Chưa đặt'],['Thứ tự',a.sort,b.sort]]
 return <>{lines.filter(([,l,r])=>l!==r).map(([name,l,r])=><View key={name} style={{gap:4}}><Text style={s.note}>{name}</Text><Text style={s.label}>{l} → <Text style={{color:c.brand}}>{r}</Text></Text></View>)}
 <Text style={s.note}>Các tiêu chí khác giữ nguyên.</Text></>
}
