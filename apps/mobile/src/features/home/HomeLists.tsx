import {ScrollView,Text,useWindowDimensions,View} from 'react-native'
import {memo,useEffect,useState} from 'react'
import {vnd} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import {type HomeFeed,type HomeItem,homeSchema} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {HotelCard} from '../../shared/ui/HotelCard'
import {labels} from '../../shared/ui/labels'
import {s} from '../../shared/ui/styles'

const cacheKey='home.feed'
export function reason({reasons,matched,location}:HomeItem){
  if(reasons.includes('SAVED'))return 'Bạn đã lưu nơi này'
  if(matched.length)return 'Có '+labels(matched.slice(0,2)).toLowerCase()
  if(reasons.includes('BUDGET'))return 'Vừa ngân sách của bạn'
  if(reasons.includes('LOCATION'))return 'Vì bạn quan tâm '+location.label
  return 'Gợi ý khám phá'
}
export function activity({weeklyBookings,weeklySaves}:HomeItem){
  if(weeklyBookings)return weeklyBookings+' lượt đặt tuần này'
  return weeklySaves+' người lưu tuần này'
}
const first=3
function List({title,note,items,ranked,inset,open}:{title:string,note:string,items:HomeItem[],ranked?:boolean,inset:number,open:(item:HomeItem)=>void}){
  const {width,fontScale}=useWindowDimensions(),[all,showAll]=useState(false)
  if(!items.length)return null
  const card=(item:HomeItem,i:number)=>{
    const chip=ranked?activity(item):reason(item)
    return <HotelCard key={item.room.id} room={item.room} name={item.hotelName} place={item.location.label} nightlyVnd={item.nightlyFromVnd} chip={chip}
      badge={ranked?String(i+1):undefined} width={ranked?undefined:Math.min(width-inset*2,230*Math.max(1,Math.min(fontScale,1.4)))} open={()=>open(item)}
      label={(ranked?'Hạng '+(i+1)+', ':'')+item.hotelName+', '+item.location.label+', Từ '+vnd(item.nightlyFromVnd)+'/đêm, '+chip}/>
  }
  return <View style={{gap:8}}>
    <View style={[s.row,{flexWrap:'nowrap'}]}>
      <Text accessibilityRole="header" style={[s.name,{flexShrink:1}]}>{title}</Text>
      {ranked&&items.length>first&&<Action title={all?'Thu gọn':'Xem tất cả'} label={(all?'Thu gọn ':'Xem tất cả ')+title.toLowerCase()} expanded={all} onPress={()=>showAll(!all)}/>}
    </View>
    <Text style={s.note}>{note}</Text>
    {ranked?<View style={{gap:12}}>{(all?items:items.slice(0,first)).map(card)}</View>:
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-inset}} contentContainerStyle={{paddingHorizontal:inset,paddingBottom:8,gap:12}}>
        {items.map(card)}
      </ScrollView>}
  </View>
}
/** Suggestions stay visible while refreshing or offline. The private cache is cleared with the account. */
export const HomeLists=memo(function HomeLists({busy,uid,inset,open}:{busy:boolean,uid:string|null|undefined,inset:number,open:(item:HomeItem)=>void}){
  const [failed,fail]=useState(false),[attempt,retry]=useState(0),[,loaded]=useState(0)
  useEffect(()=>{
    if(busy||!uid)return
    let live=true
    fail(false)
    void session.request<unknown>('home').then(raw=>{
      const data=homeSchema.parse(raw)
      if(uid!==session.port.uid())return
      session.privateCache.set(cacheKey,data)
      if(live)loaded(n=>n+1)
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[busy,uid,attempt])
  const feed=session.privateCache.get(cacheKey) as HomeFeed|undefined
  if(!feed)return failed?<Action outline title="Tải lại gợi ý" icon="refresh" onPress={()=>retry(n=>n+1)}/>:
    <Text style={s.note}>Đang tải gợi ý…</Text>
  return <View style={{gap:20,marginTop:8}}>
    <List inset={inset} open={open} items={feed.recommended} title={feed.personalized?'Gợi ý cho bạn':'Khám phá điểm đến'}
      note={feed.personalized?'Dựa trên lần tìm, phòng đã lưu và đơn đặt của bạn.':'Tìm hoặc lưu vài phòng để nhận gợi ý riêng.'}/>
    <List ranked inset={inset} open={open} items={feed.hot} title="Khách sạn hot tuần này"
      note="Xếp theo lượt đặt và lưu trong 7 ngày trên TraVi."/>
  </View>
})
