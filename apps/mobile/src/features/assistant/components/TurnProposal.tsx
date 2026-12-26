import {Text,View} from 'react-native'
import {session} from '../../../core/session/native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import type {AssistantModel} from '../hooks/useAssistant'
import {againTitle,asksAgain,type Turn} from '../turn'
import type {TurnView} from '../turn-view'
import {Changes} from './Changes'

export function TurnProposal({row,chat,view}:{row:Turn,chat:AssistantModel,view:TurnView}){
 const {apply,bind,ctx,current,hide,history,open,pending,run,x}=chat
 const {p}=view
 return <View style={s.panel}>
   <Text style={s.label}>Cập nhật nhu cầu</Text>
   {x&&<Changes a={x} b={p.criteria}/>}
   <Action solid disabled={pending} title={asksAgain(row)?againTitle(row):'Áp dụng thay đổi'} onPress={()=>void run(n=>apply(row,n))}/>
   <Action title="Chỉnh sửa" onPress={()=>{bind(undefined);open(x?.checkIn!==p.criteria.checkIn||x?.checkOut!==p.criteria.checkOut?'dates':'people')}}/><Action title="Hủy" disabled={pending} onPress={()=>void run(async n=>{
     await session.request('assistant/turns/'+row.id,'DELETE')
     if(current(n)){hide(row.id);if(ctx)await history(ctx,n)}
   })}/>
 </View>
}
