import {Text} from 'react-native'
import {ActiveBooking} from '../../shared/stay-scope/StayScope'
import {Action} from '../../shared/ui/Action'
import {Decision} from '../../shared/ui/Decision'
import {s} from '../../shared/ui/styles'
import type {ShellModel} from '../useShell'

/** A quote or a saved stay changed on the server. The guest chooses how to go on. */
export function RequestFailure({model}:{model:ShellModel}){
  const {fail,failure,form,origin,returnToSearch,route,run,separate,viewBooking}=model
  if(!failure)return null
  return failure==='ACTIVE_BOOKING_EXISTS'&&origin?<ActiveBooking criteria={origin.criteria} close={()=>fail('')}
    add={()=>separate(form)} view={()=>void run(viewBooking)}/>:<Decision title={failure==='VERSION_STALE'?'Kỳ lưu trú đã thay đổi':failure==='AVAILABILITY_CHANGED'?'Phòng không còn phù hợp':'Cần báo giá mới'} close={()=>fail('')}>
      <Text style={s.note}>Kiểm tra lại thông tin mới nhất trước khi tiếp tục.</Text>
      {failure==='VERSION_STALE'&&origin&&<Action solid title="Xem kỳ mới nhất" onPress={()=>{fail('');route(origin.id)}}/>}
      {failure!=='VERSION_STALE'&&<Action solid title="Tìm phòng khác" onPress={()=>{fail('');returnToSearch(true)}}/>}
      <Action outline title="Tìm riêng" onPress={()=>separate(form)}/>
  </Decision>
}
