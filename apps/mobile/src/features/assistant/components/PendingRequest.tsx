import {ScrollView,Text} from 'react-native'
import {session} from '../../../core/session/native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import type {AssistantModel} from '../hooks/useAssistant'
import type {Input} from '../turn'

/** A sent request without a known result. It can be checked or dropped, never resent silently. */
export function PendingRequest({chat,retry}:{chat:AssistantModel,retry:Input}){
 const {abandon,active,blocked,ctx,current,edit,epoch,note,pending,persist,reconcile,remember,run,say}=chat
 return <ScrollView style={{maxHeight:235}} contentContainerStyle={{gap:4}}>
    <Text style={s.note} accessibilityLiveRegion="polite">{note||'Chưa xác minh được yêu cầu trước. Không tự gửi lại.'}</Text>
    <Action title="Kiểm tra kết quả" outline disabled={pending} onPress={()=>void run(n=>reconcile(retry,n))}/>
    <Text style={s.note}>Ngừng kiểm tra không hủy yêu cầu đã gửi. Kết quả có thể chưa xác định.</Text>
    {(retry.lookupOnly?[false]:[true,false]).map(keep=><Action key={String(keep)} title={retry.lookupOnly?'Ngừng kiểm tra yêu cầu':keep?'Bỏ yêu cầu và giữ bản nháp':'Bỏ yêu cầu và xóa bản nháp'} disabled={pending||!!active&&(!blocked||active.id!==retry.turnId)} onPress={()=>void run(async n=>{
      if(!current(n)||session.context!==ctx)return
      await persist(undefined,retry)
      if(!current(n)||session.context!==ctx)return
      epoch.current++
      abandon(retry.turnId)
      if(session.privateCache.get('chat.workflow')===retry.turnId)session.privateCache.delete('chat.workflow')
      remember(undefined);if(!retry.lookupOnly)edit(keep?retry.text:'');say('Đã ngừng kiểm tra. Yêu cầu cũ có thể đã được xử lý.')
    })}/>)}
  </ScrollView>
}
