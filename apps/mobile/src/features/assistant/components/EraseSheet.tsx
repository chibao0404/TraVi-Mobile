import {Text} from 'react-native'
import {session} from '../../../core/session/native'
import {Action} from '../../../shared/ui/Action'
import {Decision} from '../../../shared/ui/Decision'
import {s} from '../../../shared/ui/styles'
import type {AssistantModel} from '../hooks/useAssistant'

export function EraseSheet({chat}:{chat:AssistantModel}){
 const {confirm,ctx,current,edit,epoch,list,more,open,pending,persist,remember,retry,run,setRefresh}=chat
 return <Decision title="Xóa lịch sử trò chuyện?" busy={pending} close={()=>open('')}>
   <Text style={s.note}>Kỳ lưu trú và đặt phòng vẫn được giữ nguyên.</Text>
   <Action title="Xóa lịch sử" solid disabled={pending} onPress={()=>void run(async n=>{
     if(ctx)await session.request('contexts/'+ctx.id+'/history','DELETE')
     if(current(n)){if(!retry||retry.contextId===ctx?.id)await persist();if(!current(n))return;epoch.current++;list([]);more(null);open('');confirm('');setRefresh(undefined);if(retry?.contextId===ctx?.id){remember(undefined);edit('')};session.privateCache.delete('chat.workflow');session.privateCache.delete('chat.recentPage')}
   })}/>
  </Decision>
}
