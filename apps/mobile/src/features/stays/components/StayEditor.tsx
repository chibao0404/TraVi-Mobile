import {Text,TextInput,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {formOf} from '../../../domain/criteria'
import {Sheet} from '../../../shared/search-form/Sheet'
import {Action} from '../../../shared/ui/Action'
import {dates,labels} from '../../../shared/ui/labels'
import {s} from '../../../shared/ui/styles'
import type {StaysModel} from '../useStays'
import {Summary} from './StaySummary'

export function StayEditor({model}:{model:StaysModel}){
  const {budgetInput,busy,calendar,chooseDate,compare,conflict,current,dateError,draft,draftKey,edit,initialDraft,
    issues,offline,saveEdit,submitted,validate,warn,write}=model
  if(!current||!draft)return null
  return <View style={{gap:10}}>
    {conflict&&<View style={s.panel}>
      <Text style={s.label}>Bản mới trên máy chủ</Text><Summary criteria={conflict}/>
      <Text style={s.label}>Bản nháp của bạn</Text>
      <Text>{dates(draft.checkIn,draft.checkOut)} · {draft.budgetTotalVnd?vnd(+draft.budgetTotalVnd):'Chưa giới hạn'}</Text>
      <Action outline title="Tiếp tục sửa bản nháp" onPress={()=>{compare(undefined);warn('Kiểm tra lại trước khi lưu.')}}/>
      <Action title="Bỏ nháp, dùng bản máy chủ" onPress={async()=>{
        await write(draftKey(current.id),null)
        initialDraft.current=JSON.stringify(formOf(conflict));edit(formOf(conflict));compare(undefined);warn('');validate(false)
      }}/>
    </View>}
    <Text style={s.label}>Ngày nhận và trả phòng</Text>
    <Action outline icon="calendar" title={dates(draft.checkIn,draft.checkOut)} disabled={busy} onPress={()=>chooseDate(true)}/>
    {submitted&&!!dateError&&<Text accessibilityRole="alert" style={s.bad}>Chọn đủ ngày hợp lệ. Ngày trả phải sau ngày nhận.</Text>}
    {calendar&&<Sheet kind="dates" value={draft} close={()=>chooseDate(false)} apply={v=>{
      edit({...draft,checkIn:v.checkIn,checkOut:v.checkOut});chooseDate(false)
    }}/>}
    <Text style={s.label}>Ngân sách toàn kỳ (₫)</Text>
    <TextInput ref={budgetInput} accessibilityLabel="Ngân sách toàn kỳ (₫)" style={s.input} editable={!busy}
      keyboardType="number-pad" value={draft.budgetTotalVnd} onChangeText={budgetTotalVnd=>edit({...draft,budgetTotalVnd})}/>
    {submitted&&issues?.budgetTotalVnd&&<Text style={s.bad} accessibilityRole="alert">{(/^\d+$/.test(draft.budgetTotalVnd)?'Ngân sách quá lớn. Nhập tối đa 9.007.199.254.740.991 ₫.':'Nhập số nguyên không âm, không dùng dấu phân cách.')}</Text>}
    <Text style={s.note}>{draft.guests} khách · {labels(draft.filters.mandatory)||'Không có điều kiện bắt buộc'}. Tìm lại để đổi khách hoặc bộ lọc.</Text>
    {current.linkedBookingId&&<Text>Đặt phòng liên kết không thay đổi.</Text>}
    <Text style={s.note}>Đổi ngày hoặc ngân sách cần kiểm tra lại phòng.</Text>
    <Action solid title={offline?'Giữ bản nháp':'Lưu thay đổi'} disabled={busy||!!conflict} onPress={()=>void saveEdit()}/>
  </View>
}
