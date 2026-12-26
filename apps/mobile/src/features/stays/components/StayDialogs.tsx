import {Text} from 'react-native'
import {ActiveBooking} from '../../../shared/stay-scope/StayScope'
import {Action} from '../../../shared/ui/Action'
import {ConfirmDialog} from '../../../shared/ui/ConfirmDialog'
import {Decision} from '../../../shared/ui/Decision'
import {s} from '../../../shared/ui/styles'
import type {StayActions} from '../useStayActions'
import type {StaysModel} from '../useStays'
import {SavedRoomItem} from './SavedRoomItem'

export function StayDialogs({model,actions}:{model:StaysModel,actions:StayActions}){
  const {busy,current,load,names,setMode,transaction}=model
  const {askRemove,decide,decision,enter,independent,remove,removeRoom,unavailable}=actions
  if(!current)return null
  return <>
    {remove&&<ConfirmDialog title="Bỏ phương án này?" action="Bỏ phương án" keep="Giữ lại" cancel={()=>askRemove(undefined)} busy={busy} confirm={()=>void removeRoom()}>
      <SavedRoomItem id={remove} room={names[remove]??'Phòng đã chọn'}/>
      <Text style={s.note}>Chỉ bỏ phòng khỏi danh sách đã lưu. Đặt phòng hiện tại không bị hủy.</Text>
    </ConfirmDialog>}
    {decision==='last'&&<Decision title="Đây là phương án cuối" close={()=>decide('')}>
      <Text style={s.note}>{current.linkedBookingId?'Kỳ có lịch sử đặt phòng nên không thể xóa. ':''}Cần giữ ít nhất một phương án.</Text>
      <Action solid title="Tìm phương án thay thế" onPress={()=>{decide('');void enter('replace')}}/>
      {!current.linkedBookingId&&<Action outline title="Xóa cả kỳ" onPress={()=>{decide('');setMode('delete')}}/>}
    </Decision>}
    {decision==='active'&&<ActiveBooking criteria={current.criteria} add={independent} close={()=>decide('')}
      view={()=>{decide('');if(current.linkedBookingId)transaction?.('booking',current.linkedBookingId);else void load()}}/>}
    {(decision==='stale'||decision==='unavailable')&&<Decision title={decision==='stale'?'Kỳ lưu trú đã thay đổi':'Phòng không còn phù hợp với kỳ này'} close={()=>decide('')}>
      {decision==='unavailable'&&unavailable&&<Text style={s.note}>{unavailable.name} · {unavailable.capacity} khách · {unavailable.description}</Text>}
      <Action solid title={decision==='stale'?'Xem kỳ mới nhất':'Tìm phòng khác'} onPress={()=>{decide('');if(decision==='stale')void load();else void enter('search')}}/>
      <Action outline title="Tìm riêng" onPress={independent}/>
    </Decision>}
  </>
}
