import {Text,View} from 'react-native'
import {memo,useState} from 'react'
import {vnd} from '../../core/i18n/vi'
import {useHome} from '../../data/feeds.api'
import type {HomeItem} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {HotelCard} from '../../shared/ui/HotelCard'
import {s} from '../../shared/ui/styles'
import {Suggestions} from './Suggestions'

export function activity({weeklyBookings,weeklySaves}:HomeItem){
  if(weeklyBookings)return weeklyBookings+' lượt đặt tuần này'
  return weeklySaves+' người lưu tuần này'
}
const first=3
function Hot({items,open}:{items:HomeItem[],open:(item:HomeItem)=>void}){
  const [all,showAll]=useState(false),title='Khách sạn hot tuần này'
  if(!items.length)return null
  return <View style={{gap:8}}>
    <View style={[s.row,{flexWrap:'nowrap'}]}>
      <Text accessibilityRole="header" style={[s.name,{flexShrink:1}]}>{title}</Text>
      {items.length>first&&<Action title={all?'Thu gọn':'Xem tất cả'} label={(all?'Thu gọn ':'Xem tất cả ')+title.toLowerCase()} expanded={all} onPress={()=>showAll(!all)}/>}
    </View>
    <Text style={s.note}>Xếp theo lượt đặt và lưu trong 7 ngày trên TraVi.</Text>
    <View style={{gap:9}}>{(all?items:items.slice(0,first)).map((item,i)=><HotelCard key={item.room.id} room={item.room} cover={item.cover} name={item.hotelName} place={item.location.label}
      nightlyVnd={item.nightlyFromVnd} chip={activity(item)} badge={String(i+1)} open={()=>open(item)}
      label={'Hạng '+(i+1)+', '+item.hotelName+', '+item.location.label+', Từ '+vnd(item.nightlyFromVnd)+'/đêm, '+activity(item)}/>)}</View>
  </View>
}
/** Hotels stay visible while refreshing or offline. The cache is cleared with the account. The endless list comes last. */
export const HomeLists=memo(function HomeLists({busy,inset,open}:{busy:boolean,inset:number,open:(item:HomeItem)=>void}){
  const {pages,failed,loading,more,next,retry}=useHome(busy),head=pages?.[0]
  if(!pages||!head)return failed?<Action outline title="Tải lại gợi ý" icon="refresh" onPress={retry}/>:
    <Text style={s.note}>Đang tải gợi ý…</Text>
  return <View style={{gap:16,marginTop:8}}>
    <Hot items={head.hot} open={open}/>
    {!!head.items.length&&<View style={{gap:8}}>
      <Text accessibilityRole="header" style={s.name}>{head.personalized?'Gợi ý cho bạn':'Khám phá điểm đến'}</Text>
      <Text style={s.note}>{head.personalized?'Dựa trên lần tìm, phòng đã lưu và đơn đặt của bạn.':'Tìm hoặc lưu vài phòng để nhận gợi ý riêng.'}</Text>
      <Suggestions pages={pages} inset={inset} open={open} more={more} loading={loading} failed={failed} next={next}/>
    </View>}
  </View>
})
