import {View} from 'react-native'
import {session} from '../../../core/session/native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import type {AssistantModel} from '../hooks/useAssistant'
import type {Turn} from '../turn'
import type {TurnView} from '../turn-view'

/** Buttons that answer what the assistant still needs to know. */
export function TurnQuestion({row,chat,view}:{row:Turn,chat:AssistantModel,view:TurnView}){
 const {choose,clarify,ctx,eligible,home,reviewSlots,run}=chat
 const {r,slots}=view
 return <>
   {(!!ctx?.scope.bookingId||/sửa kỳ đã lưu/.test(r.summary))&&<Action title="Đổi ngữ cảnh" outline onPress={()=>void run(choose)}/>}
   {!ctx?.scope.bookingId&&!/sửa kỳ đã lưu/.test(r.summary)&&!session.privateCache.has('used.'+row.id)&&<View style={s.panel}>
    {(ctx?.scope.stayId||session.origin)?<Action title="Đổi ngữ cảnh" outline onPress={()=>void run(choose)}/>:
     !eligible(row)?<Action title="Kiểm tra lại ở Tìm phòng" outline onPress={home}/>:
     slots?<Action title={slots.needsDates?'Chọn ngày lưu trú':slots.amount&&!slots.unit?'Chọn cách tính ngân sách':'Kiểm tra nhu cầu'} outline onPress={()=>reviewSlots(row)}/>:<>
      {/ngày|lịch/i.test(r.summary)&&<Action title="Chọn ngày lưu trú" icon="calendar-month-outline" outline onPress={()=>{
        const a=r.actions.find((item:any)=>item.resourceId===row.id&&item.type==='EDIT_SEARCH'&&item.label.endsWith('VND/đêm'))
        clarify(row,'dates',undefined,a?Number(a.label.split(' · ')[1].split(' ')[0]):undefined)
      }}/>}
      {!/ngày|lịch/i.test(r.summary)&&r.actions.filter((item:any)=>item.resourceId===row.id&&item.type==='EDIT_SEARCH'&&item.label.includes(' VND')).map((item:any)=>{
        const value=Number(item.label.match(/(\d+) VND/)?.[1])
        const per=item.label.endsWith('/đêm')
        return <Action key={item.label} outline title={item.label.split(' · ')[0]} onPress={()=>clarify(row,per?'dates':'amount',per?undefined:value,per?value:undefined,item.label.split(' · ')[0])}/>
      })}
      {/ngân sách|triệu|mỗi đêm|khách/i.test(r.summary)&&<Action outline title="Khách và ngân sách" onPress={()=>clarify(row,'people')}/>}
     </>}
    {!/ngày|lịch|ngân sách|mỗi đêm|khách/i.test(r.summary)&&<Action title={/đặt phòng cần xem/i.test(r.summary)?'Đổi ngữ cảnh':'Chọn phòng ở Tìm phòng'} outline onPress={()=>/đặt phòng cần xem/i.test(r.summary)?void run(choose):home()}/>}
   </View>}
 </>
}
