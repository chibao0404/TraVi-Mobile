import {Text,View} from 'react-native'
import {Action} from '../../../shared/ui/Action'
import {Decision} from '../../../shared/ui/Decision'
import {s} from '../../../shared/ui/styles'
import {period} from '../criteria-text'
import type {AssistantModel} from '../hooks/useAssistant'
import {Source} from './Source'

export function SourceSheet({chat}:{chat:AssistantModel}){
 const {choice,choices,loadGroup,note,open,pages,pending,pick,registered,run,switchTo}=chat
 return <Decision title="Đổi ngữ cảnh" busy={pending} close={()=>open('')} footer={
    <Action solid title="Xác nhận ngữ cảnh" disabled={!choice||pending} onPress={()=>choice&&void run(n=>switchTo(n,choice))}/>}>
    <Text style={s.note}>Chọn thông tin mà trợ lý sẽ sử dụng.</Text>
    {(['current','stays','bookings'] as const).map(kind=>{
      if(kind!=='current'&&!registered)return null
      const items=choices.filter(item=>(item.booking?'bookings':item.stay?'stays':'current')===kind)
      const token=pages[kind]
      return <View key={kind} style={{gap:8}}>
        {kind!=='current'&&<Text style={s.name}>{kind==='stays'?'Kỳ lưu trú đã lưu':'Đơn đặt phòng'}</Text>}
        {items.map(item=><Source key={item.stay?.id??item.booking?.id??'current'} title={item.label} detail={item.detail}
          extra={item.booking?period(item.booking.criteria):undefined} confirmed={item.booking?.status==='CONFIRMED'} selected={choice===item} choose={()=>{if(!pending)pick(item)}}/>)}
        {!items.length&&token===null&&<Text style={s.note}>Chưa có dữ liệu</Text>}
        {kind!=='current'&&!!token&&<Action outline disabled={pending} title={token.startsWith('!')?'Chưa tải được · Thử lại':'Xem thêm'} onPress={()=>void run(n=>loadGroup(n,kind,token.replace(/^!/,'')||null,choices.slice()))}/>}
      </View>
    })}
    {!!note&&<Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text>}
    {pending&&<Text style={s.note}>Đang cập nhật…</Text>}
  </Decision>
}
