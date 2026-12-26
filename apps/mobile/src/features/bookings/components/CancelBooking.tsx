import {Text} from 'react-native'
import {requestId} from '../../../data/booking-journal'
import type {Booking} from '../../../domain/booking'
import {ConfirmDialog} from '../../../shared/ui/ConfirmDialog'
import {dates} from '../../../shared/ui/labels'
import {s} from '../../../shared/ui/styles'
import type {TransactionsModel} from '../useTransactions'

export function CancelBooking({booking:cancel,model}:{booking:Booking,model:TransactionsModel}){
  const {ask,blocked,error,report,row,sending,submit}=model
  return <ConfirmDialog title="Hủy đặt phòng?" action="Xác nhận hủy" keep="Giữ đặt phòng"
    error={error} busy={sending} cancel={()=>{ask(undefined);report('')}} confirm={()=>{
      if(blocked||row?.version!==cancel.version||!row.cancelAllowed)return report('Trạng thái đã thay đổi. Đóng để kiểm tra lại.')
      void submit({operation:'CANCEL_BOOKING',id:cancel.id,key:requestId(),body:{expectedVersion:cancel.version,reason:null}})
    }}>
    <Text style={s.label}>#{cancel.id.slice(0,8).toUpperCase()} · {dates(cancel.criteria.checkIn!,cancel.criteria.checkOut!)}</Text>
    <Text style={s.note}>Phòng sẽ được trả lại kho. Bạn không thể hoàn tác thao tác này.</Text>
  </ConfirmDialog>
}
