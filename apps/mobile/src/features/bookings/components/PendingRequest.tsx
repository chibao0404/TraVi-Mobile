import {Text} from 'react-native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import type {TransactionsModel} from '../useTransactions'

/** A request whose answer never arrived. It can be checked or sent again with its first key. */
export function PendingRequest({model}:{model:TransactionsModel}){
  const {back,intent,sending,submit}=model
  return <>
    {intent&&<>
      <Text style={s.name}>Chưa rõ kết quả</Text>
      <Text style={s.note}>Yêu cầu {intent.operation==='CANCEL_BOOKING'?'hủy phòng':intent.operation==='CREATE_QUOTE'?'báo giá':'đặt phòng'} có thể đã được nhận. Gửi lại sẽ dùng đúng mã và nội dung ban đầu.</Text>
      {intent.operation!=='CREATE_QUOTE'&&<Action disabled={sending} solid title="Kiểm tra kết quả" onPress={()=>void submit()}/>}
      <Action disabled={sending} outline title="Gửi lại yêu cầu cũ" onPress={()=>void submit(intent,true)}/>
    </>}
    {intent===null&&<Text style={s.note}>Không còn yêu cầu cần kiểm tra.</Text>}
    <Action disabled={sending} title="Về danh sách đặt phòng" onPress={back}/>
  </>
}
