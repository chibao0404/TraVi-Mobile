import {session} from '../../core/session/native'
import {issueQuote} from '../../data/issue-quote'
import {comparison} from '../../data/slices'
import {store} from '../../data/store'
import {Assistant} from '../../features/assistant/Assistant'
import {shellButton} from '../components/shell-button'
import {StatusNote} from '../components/StatusNote'
import type {ShellModel} from '../useShell'

export function ChatTab({model}:{model:ShellModel}){
  const {boot,busy,dialog,go,online,open,registered,run,transaction}=model
  const button=shellButton(busy)
  return <Assistant feedback={<>{dialog!=='gate'&&<StatusNote model={model}/>}{!online&&!busy&&button('common.retry',()=>void run(boot))}</>} key={session.generation} online={online} home={()=>go('home')} booking={id=>transaction('booking',id)} quote={(id,rooms)=>{if(registered)void run(()=>issueQuote(id,(next,key,prior)=>{
    if(next==='quote'&&key)session.privateCache.set('chat.quoteReturn',{id:key,context:session.context})
    transaction(next,key,prior)
  },undefined,rooms));else {const view=store.getState().browse;store.dispatch(comparison.actions.remember({action:'quote',...(rooms?{rooms}:{}),sourceRoute:'home',selectedRoomIds:rooms?.map(r=>r.roomId)??[id],scroll:0,fingerprint:JSON.stringify(session.context?.criteria),contextId:view.contextId,revision:session.context?.revision}));open('gate')}}}/>
}
