import {Text} from 'react-native'
import {ScopeLabel} from '../../../shared/stay-scope/StayScope'
import {Action} from '../../../shared/ui/Action'
import {Decision} from '../../../shared/ui/Decision'
import {StackHeader} from '../../../shared/ui/Headers'
import {s} from '../../../shared/ui/styles'
import {InlineForecast} from '../../weather/components/InlineForecast'
import type {ExploreModel} from '../useExplore'

type Props={model:ExploreModel}
/** Shows which saved stay the search belongs to, and asks before the search leaves it. */
export function StayScopeBar({model:{decide,decision,form,originStay,separate,stay}}:Props){
  return <>
    <ScopeLabel separate={()=>separate(form)} stay={stay}/>
    {decision&&<Decision title="Nhu cầu khác với kỳ đã lưu" close={()=>decide(undefined)}>
      <Text style={s.note}>Tìm riêng để giữ nguyên {originStay?.label}. Nếu cập nhật kỳ, bạn sẽ chọn lại phương án và xác nhận trước khi lưu.</Text>
      <Action solid title="Tìm riêng" onPress={()=>{decide(undefined);separate(decision)}}/>
      <Action outline title="Cập nhật kỳ" onPress={()=>{decide(undefined);separate(decision,true)}}/>
    </Decision>}
  </>
}
export function Notice({model:{notice}}:Props){
  return notice?<Text accessibilityRole="alert" style={s.bad}>{notice}</Text>:null
}
export function RoomLimit(){
  return <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.bad}>Chọn tối đa 3 phòng. Bỏ một phòng để chọn phòng khác.</Text>
}
export function FiltersButton({model:{open}}:Props){
  return <Action outline title="Bộ lọc" icon="tune-variant" onPress={()=>open('filter')}/>
}
export function DatesButton({model:{form,open,page,period}}:Props){
  return <Action outline={page==='results'} title={form.checkIn?period:'Chọn ngày ở'} label="Chọn ngày ở" icon="calendar-month-outline" onPress={()=>open('dates')}/>
}
export function PeopleButton({model:{open,page,party}}:Props){
  return <Action outline={page==='results'} title={party} icon="account-multiple-outline" onPress={()=>open('people')}/>
}
export function StayInfo({model:{form,period}}:Props){
  return <Text style={s.note}>{period} · {form.guests} khách</Text>
}
export function PageHeader({model}:Props){
  const {back,feedback,page,status}=model
  return <>
    <StackHeader title={page==='sale'?'Flash Sale':page==='results'?'Kết quả':page==='compare'?'So sánh cùng kỳ':page==='hotel'?'Khách sạn':'Chi tiết phòng'} back={back}/>
    <StayScopeBar model={model}/>{feedback}
    {page==='results'&&status!=='loading'&&<FiltersButton model={model}/>}
  </>
}
/** Under the photos of a room or hotel. The photos carry their own back button. */
export function PageNotes({model}:Props){
  return <><StayScopeBar model={model}/>{model.feedback}</>
}
export function RoomWeather({model,kind,id}:Props&{kind:'hotel'|'room',id:string}){
  const {contextId,criteria,result,stale}=model
  return criteria&&contextId&&result&&!stale?
    <InlineForecast origin={{kind,id,contextId,version:result.contextRevision,locationId:criteria.locationId,
      checkIn:criteria.checkIn,checkOut:criteria.checkOut}}/>:null
}
