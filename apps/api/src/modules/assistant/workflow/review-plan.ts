import {guardDecision} from '../intent/intent.js'
import type {Plan} from './rule-plan.js'
import type {Turn} from './turn-state.js'

/** Applies the rules no planner can override, then words what the guest must confirm before a search. */
export function reviewPlan({request,criteria:c,scope,semantic,independent,actionMode}:Turn,planned:Plan){
  const denied=guardDecision(planned.policy,planned.flow,scope,request.text,semantic)
  const {policy,flow}=denied?{policy:denied,flow:undefined}:planned
  const slots=flow?.kind==='search'?flow.slots:independent&&policy.amount&&!policy.resume&&c.guests?
    {amount:policy.amount,guests:c.guests,needsDates:!c.checkIn||!c.checkOut,until:new Date(Date.now()+300000).toISOString()}:undefined
  if(flow){
    delete policy.change
    delete policy.tool
    delete policy.amount
    delete policy.resume
    delete policy.slots
    policy.status='NEEDS_INPUT'
    if(flow.kind==='uncertain')policy.summary=flow.summary
    else{
      const info=flow.slots
      policy.resume=info.needsDates?'dates':'unit'
      const hint=info.needsDates?'Chọn ngày nhận và trả phòng.':info.amount&&!info.unit?
        'Bạn muốn tính ngân sách mỗi đêm hay toàn kỳ?':'Kiểm tra tiêu chí trước khi tìm phòng.'
      const nights=(Date.parse(info.departure??c.checkOut)-Date.parse(info.arrival??c.checkIn))/86400000
      const nightly=info.unit==='NIGHT'
      const amount=info.amount?info.amount.toLocaleString('vi-VN')+' ₫'+(nightly?'/đêm':''):''
      const total=nightly&&info.amount&&!info.needsDates&&Number.isInteger(nights)&&nights>0?
        (info.amount*nights).toLocaleString('vi-VN')+' ₫ toàn kỳ':''
      policy.summary=[info.guests?info.guests+' khách':'',info.preferences?.includes('desk')?'Ưu tiên bàn làm việc':info.preferences?.includes('wifi')?'Ưu tiên Wi-Fi':'',amount,actionMode&&nightly?'× '+nights+' đêm':'',total,hint].filter(Boolean).join(' · ')
      if(info.amount&&!info.unit&&!info.needsDates)policy.amount=info.amount
    }
  }
  if((scope.stayId||scope.bookingId)&&policy.change&&(!policy.change.sort||scope.bookingId)){
    policy.status='NEEDS_INPUT'
    policy.summary=scope.bookingId?'Đặt phòng chỉ cho phép xem. Hãy chuyển sang nhu cầu đang tìm.':'Hãy sửa kỳ đã lưu trong Tài khoản hoặc chuyển sang nhu cầu đang tìm để đổi tiêu chí.'
    delete policy.change
  }
  return {policy,flow,slots,selected:denied?undefined:planned.selected}
}
export type Review=ReturnType<typeof reviewPlan>
