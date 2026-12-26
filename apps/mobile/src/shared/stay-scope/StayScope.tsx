import {Text,View} from 'react-native'
import {vnd} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import type {Criteria} from '../../domain/criteria'
import {Action} from '../ui/Action'
import {Decision} from '../ui/Decision'
import {dates} from '../ui/labels'
import {s} from '../ui/styles'
import {c} from '../ui/tokens'

export function ScopeLabel({separate,stay}:{separate:()=>void,stay?:()=>void}){
  const origin=session.origin
  if(!origin)return null
  return <View style={[s.panel,{backgroundColor:c.surfaceSubtle,gap:4}]}>
    <Text style={s.label}>{origin.update?'Tìm riêng · Chưa cập nhật kỳ':'Đang tìm theo kỳ'} · {origin.label}</Text>
    {origin.update&&<Text style={s.note}>Chọn Lưu để xác nhận các phương án thay thế. Đặt phòng lúc này sẽ không liên kết với kỳ.</Text>}
    <View style={s.row}>
      {stay&&<Action title="Về kỳ lưu trú" icon="chevron-left" onPress={stay}/>}
      <Action outline title="Tìm riêng" onPress={separate}/>
    </View>
  </View>
}
export function ActiveBooking({criteria,add,view,close}:{criteria:Criteria,add:()=>void,view?:()=>void,close:()=>void}){
  return <Decision title="Kỳ lưu trú này đã có đặt phòng" close={close}>
    <Text style={s.note}>Đặt thêm bằng nhu cầu riêng. Đặt phòng hiện tại và theo dõi của kỳ vẫn giữ nguyên.</Text>
    <Text style={s.label}>{dates(criteria.checkIn!,criteria.checkOut!)} · {criteria.guests} khách</Text>
    <Text style={s.note}>{criteria.budgetTotalVnd===null?'Chưa giới hạn ngân sách':vnd(criteria.budgetTotalVnd)+' toàn kỳ'}</Text>
    <Action solid title="Đặt thêm phòng" onPress={add}/>
    {view&&<Action outline title="Xem đặt phòng hiện tại" onPress={view}/>}
  </Decision>
}
