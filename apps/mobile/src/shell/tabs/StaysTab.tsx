import {session} from '../../core/session/native'
import {formOf} from '../../domain/criteria'
import {Transactions} from '../../features/bookings/Transactions'
import {Stays} from '../../features/stays/Stays'
import {shellButton} from '../components/shell-button'
import {memory} from '../route-memory'
import type {ShellModel} from '../useShell'

export function StaysTab({model}:{model:ShellModel}){
  const {boot,busy,canReadStays,editing,flow,go,leave,list,open,previous,resource,restoreScroll,returnToSearch,route,
    run,separate,setReview,stayId,stayReady,transaction}=model
  if(busy)return null
  if(!canReadStays)return shellButton(busy)('auth.login',()=>open('login'),true)
  return flow?<Transactions key={flow+resource+session.generation} kind={flow} id={resource} previous={previous} search={returnToSearch} separate={criteria=>separate(formOf(criteria))} latest={id=>route(id)} open={transaction} back={leave}/>:<Stays transaction={transaction} loaded={()=>{stayReady.current=true;restoreScroll(0,Infinity)}} position={memory.position} retry={()=>void run(boot)} key={(stayId??'list')+String(editing)+session.generation} top={()=>list.current?.scrollTo({y:0,animated:false})} stayId={stayId} editing={editing} route={route} recover={()=>setReview([])} home={()=>go('home')} chat={()=>go('chat')}/>
}
