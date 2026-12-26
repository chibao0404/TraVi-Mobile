import {Text,TextInput,View} from 'react-native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {styles} from '../assistant.styles'
import type {AssistantModel} from '../hooks/useAssistant'
import {PendingRequest} from './PendingRequest'

export function Composer({chat}:{chat:AssistantModel}){
 const {active,blocked,ctx,edit,follow,locatePending,missingTurn,note,online,pending,retry,run,scroll,send,text,
   timedOut,turns}=chat
 return <View style={s.dock}>
   {!online&&!note&&<Text style={s.note}>Bạn đang ngoại tuyến. Không tự gửi lại tin nhắn.</Text>}
   {blocked&&!!turns.length&&<Action title={timedOut?'Ngữ cảnh đã hết hạn · Khôi phục':'Ngữ cảnh không còn khả dụng · Khôi phục'} outline onPress={()=>{follow.current=false;scroll.current?.scrollTo({y:0})}}/>}
   {retry&&(blocked||!ctx||missingTurn===retry.turnId)&&<PendingRequest chat={chat} retry={retry}/>}
   {!!note&&(!blocked||!retry)&&<Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text>}
   <View style={styles.line}>
     <TextInput accessibilityLabel="Nhập yêu cầu" editable={!blocked&&!retry&&!pending} multiline maxLength={2000} value={text} onChangeText={edit}
       placeholder="Nhập yêu cầu của bạn…" placeholderTextColor={c.textSecondary} style={[s.input,{flex:1,maxHeight:144,borderRadius:24,color:c.textPrimary}]}/>
     <View style={styles.send}><Action solid icon="arrow-up" label="Gửi" title="" disabled={blocked||pending||!!active||!text.trim()||!!retry} onPress={()=>void run(n=>send(n))}/></View>
   </View>
   {retry&&ctx&&missingTurn!==retry.turnId&&!blocked&&!active&&<Action outline title={retry.contextId===ctx?.id?'Kiểm tra lại yêu cầu đã gửi':'Mở lại ngữ cảnh trước'} onPress={()=>void run(n=>retry.contextId===ctx?.id?send(n,retry):locatePending(n))}/>}
   </View>
}
