import {Text,View} from 'react-native'
import {codeOf,fresh,scope,useAskMutation,useRequestsQuery} from '../../data/support.api'
import {problem,requestNames,requestStatus,type RequestDraft as Draft} from '../../domain/request'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'

/** What the assistant prepared for the hotel. It leaves the phone only when the guest presses the button. */
export function RequestDraft({draft:{bookingId,kind,message,context},turnId}:{draft:Draft,turnId:string}){
  const who=scope(),{data}=useRequestsQuery({...who,bookingId},{refetchOnMountOrArgChange:fresh.requests}),[send,{isLoading,error,data:made}]=useAskMutation()
  const sent=data?.items.find(r=>r.id===made?.id)??made??data?.items.find(r=>r.kind===kind&&(r.status==='OPEN'||r.message===message))
  return <View style={[s.panel,{gap:6}]}>
    <Text style={s.label}>{requestNames[kind]}</Text>
    <Text style={s.note}>{message}</Text>
    {context.length>0&&<><Text style={s.note}>Gửi kèm {context.length} tin nhắn trước:</Text>{context.map((line,i)=><Text key={i} style={s.note}>• {line}</Text>)}</>}
    {sent?<Text accessibilityLiveRegion="polite" style={s.label}>{sent.status==='OPEN'?'Đã gửi · ':''}{requestStatus[sent.status]}{sent.reply?': '+sent.reply:''}</Text>:
      <Action solid icon="send-outline" title={isLoading?'Đang gửi…':'Gửi cho khách sạn'} disabled={isLoading} onPress={()=>void send({...who,bookingId,kind,message,turnId})}/>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.bad}>{problem(codeOf(error))}</Text>}
  </View>
}
