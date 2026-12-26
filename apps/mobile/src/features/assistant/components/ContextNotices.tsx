import {Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {session} from '../../../core/session/native'
import {formOf,validateDraft} from '../../../domain/criteria'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {meta} from '../criteria-text'
import type {AssistantModel} from '../hooks/useAssistant'
import {sync} from '../sync-context'

/** The context expired, or its server copy moved on. */
export function ContextNotices({chat}:{chat:AssistantModel}){
 const {blocked,choose,conflict,ctx,current,epoch,home,pending,restoring,retry,run,say,setConflict,setContext,switchTo,
   timedOut,x}=chat
 return <>
   {blocked&&<View style={s.panel}>
     <Text style={s.name}>{timedOut?'Ngữ cảnh đã hết hạn':'Ngữ cảnh không còn khả dụng'}</Text>
     <Text style={s.note}>{meta(x)} · Tin nhắn cũ chỉ để xem lại.</Text>
     <Action solid title="Bắt đầu lại" disabled={pending||!!retry} onPress={()=>void run(async n=>{
       if(!ctx)return
       if(ctx.scope.stayId||ctx.scope.bookingId){await choose(n);return}
       if(!validateDraft(formOf(ctx.criteria)).criteria){home();return}
       await switchTo(n,{detail:'',label:'Nhu cầu đang tìm'})
     })}/>
     <Action outline title="Đổi ngữ cảnh" onPress={()=>void run(choose)}/>
   </View>}
   {restoring&&<Text style={s.note}>Đang mở hội thoại…</Text>}
   {!blocked&&conflict&&<View style={s.panel}>
     <Text style={s.label}>Bản trên máy chủ</Text>
     <Text style={s.note}>{meta(conflict.criteria)} · {conflict.criteria.budgetTotalVnd?vnd(conflict.criteria.budgetTotalVnd):'Chưa có ngân sách'}</Text>
     <Action title="Dùng bản trên máy chủ" onPress={()=>{if(ctx!==session.context||!current(epoch.current))return;session.context=conflict;setContext(conflict);sync(conflict);setConflict(undefined);say('Đã đồng bộ nhu cầu.')}}/>
   </View>}
 </>
}
