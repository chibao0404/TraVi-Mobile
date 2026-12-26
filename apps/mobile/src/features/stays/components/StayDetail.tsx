import {Pressable,Text,View} from 'react-native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {WeatherEntry} from '../../weather/WeatherEntry'
import type {StayActions} from '../useStayActions'
import type {StaysModel} from '../useStays'
import {Recheck,SavedRoomItem} from './SavedRoomItem'
import {StayDialogs} from './StayDialogs'
import {Summary} from './StaySummary'

export function StayDetail({model,actions}:{model:StaysModel,actions:StayActions}){
  const {busy,current,load,names,offline,retry,route,setMode,startEdit,transaction,warn}=model
  const {active,askRemove,decide,enter,linked,pendingLink}=actions
  if(!current)return null
  return <View style={{gap:14}}>
    <Summary criteria={current.criteria}/>
    <WeatherEntry context={"Theo kỳ "+current.label} origin={{kind:"stay",id:current.id,version:current.revision,locationId:current.criteria.locationId,checkIn:current.criteria.checkIn,checkOut:current.criteria.checkOut}} choose={()=>route?route(current.id,true):void startEdit(current)}/>
    {current.linkedBookingId&&<View style={s.panel}>
      <Text style={s.name}>Đặt phòng liên kết</Text>
      <Text style={s.note}>{linked?({PENDING:'Chờ xác nhận',CONFIRMED:'Đã xác nhận',CANCELLED:'Đã hủy',REJECTED:'Bị từ chối'})[linked.status]:'Chưa xác minh trạng thái'}</Text>
      <Action outline title="Xem đặt phòng" onPress={()=>transaction?.('booking',current.linkedBookingId!)}/>
      {pendingLink&&<Action title="Tải lại trạng thái" disabled={busy||!!offline} onPress={()=>void load()}/>}
    </View>}
    <Text accessibilityRole="header" style={s.name}>Phương án đã lưu · {current.candidateRoomIds.length}</Text>
    {current.candidatesNeedRefresh&&<Recheck/>}
    {current.candidateRoomIds.map((id,i)=>{
      const room=names[id]??'Phương án '+(i+1)
      const name=typeof room==='string'?room:room.name
      const disabled=busy||!!offline
      return <View key={id} style={s.panel}>
        <View style={{flexDirection:'row',alignItems:'center'}}>
          <View style={{flex:1}}><SavedRoomItem id={id} room={room}/></View>
          <Action title="" icon="trash-can-outline" label={'Bỏ '+name} disabled={disabled}
            onPress={()=>current.candidateRoomIds.length===1?decide('last'):askRemove(id)}/>
        </View>
        <Text style={s.note}>{current.candidatesNeedRefresh?'Cần kiểm tra lại':'Chưa giữ phòng · Kiểm tra giá khi xem báo giá'}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          <View style={{flexGrow:1,flexBasis:138}}><Action outline title="Xem chi tiết" disabled={disabled} onPress={()=>void enter('detail',id)}/></View>
          <View style={{flexGrow:1,flexBasis:138}}><Action solid title={active?'Đặt thêm phòng':'Xem báo giá'} disabled={disabled||pendingLink} onPress={()=>void enter('quote',id)}/></View>
        </View>
      </View>
    })}
    <StayDialogs model={model} actions={actions}/>
    {offline?<Action outline title="Kết nối lại" onPress={()=>retry?.()}/>:<Text style={s.note}>Đã đồng bộ · {new Date(current.updatedAt).toLocaleString('vi-VN')}</Text>}
    <Text style={s.note}>{current.watchId?'Đã có theo dõi':'Chưa theo dõi'} · Chưa hỗ trợ dự báo thời tiết</Text>
    <Action solid title="Sửa kỳ lưu trú" disabled={busy} onPress={()=>route?route(current.id,true):void startEdit(current)}/>
    <Action outline title="Tìm lại theo kỳ này" disabled={busy||!!offline} onPress={()=>void enter('search')}/>
    <Action outline title="Tiếp tục với trợ lý" disabled={busy||!!offline} onPress={()=>void enter('chat')}/>
    {current.linkedBookingId?<Text style={s.note}>Kỳ đã liên kết đặt phòng nên không thể xóa.</Text>:
      <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||!!offline}} style={s.action}
        disabled={busy||!!offline} onPress={()=>{warn('');setMode('delete')}}><Text style={[s.bad,{opacity:offline||busy?0.44:1}]}>Xóa kỳ lưu trú</Text></Pressable>}
  </View>
}
