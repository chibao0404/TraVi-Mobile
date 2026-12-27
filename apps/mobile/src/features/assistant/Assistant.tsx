import {useRef} from 'react'
import {ScrollView,Text,useWindowDimensions,View} from 'react-native'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {styles} from './assistant.styles'
import {AssistantHeader} from './components/AssistantHeader'
import {ClarificationSheets} from './components/ClarificationSheets'
import {Composer} from './components/Composer'
import {ContextNotices} from './components/ContextNotices'
import {EraseSheet} from './components/EraseSheet'
import {SourceSheet} from './components/SourceSheet'
import {TurnItem} from './components/TurnItem'
import {Welcome} from './components/Welcome'
import {type AssistantModel,useAssistant} from './hooks/useAssistant'
import {session} from '../../core/session/native'
import {turnAge} from './turn-view'
import type {AssistantProps} from './hooks/useChatState'

/** The same values, with functions that keep one identity and always run their newest version. */
function useSteady(chat:AssistantModel){
 const latest=useRef(chat),kept=useRef<Record<string,unknown>>({})
 latest.current=chat
 const steady:Record<string,unknown>={...chat}
 for(const [key,value] of Object.entries(chat))if(typeof value==='function')
   steady[key]=kept.current[key]??=(...args:unknown[])=>(latest.current as any)[key](...args)
 return steady as AssistantModel
}
export function Assistant(props:AssistantProps){
 const chat=useAssistant(props),steady=useSteady(chat)
 const {blocked,ctx,cursor,edit,follow,history,historyError,home,lastTop,note,receipt,recover,refresh,restoring,retry,
   run,scroll,sheet,turns}=chat
 const {fontScale,height}=useWindowDimensions()
 const pin=fontScale<=1.25&&height>540
 return <View style={{flex:1,backgroundColor:c.surfaceSubtle}}>
  {pin&&<View style={{paddingHorizontal:12,paddingTop:9}}><AssistantHeader chat={chat}/></View>}
  <View style={styles.frame}>
  <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:10,gap:10}}
   onScrollBeginDrag={()=>{follow.current=false}} onContentSizeChange={()=>{if(follow.current&&turns.length)requestAnimationFrame(()=>{
     if(!follow.current)return
     // An itinerary is long, so open it at its question instead of at the paid card below it.
     if(turns.at(-1)?.response?.trip)scroll.current?.scrollTo({y:Math.max(0,lastTop.current-8),animated:false})
     else scroll.current?.scrollToEnd({animated:false})
   })}}>
   {!pin&&<AssistantHeader chat={chat}/>}
   <ContextNotices chat={chat}/>
   {restoring&&<Text style={s.note}>Đang mở hội thoại…</Text>}
   {historyError&&<Action title="Tải lại lịch sử" outline onPress={()=>void run(recover)}/>}
   {!!cursor&&ctx&&<Action title="Xem tin trước" onPress={()=>void run(n=>history(ctx,n,cursor))}/>}
   {!blocked&&!restoring&&!historyError&&!turns.length&&!retry&&<Welcome booked={!!ctx?.scope.bookingId} fill={edit}/>}
   {turns.map(row=><TurnItem key={row.id} row={row} chat={steady} age={turnAge(row,chat.clock,refresh)} synced={ctx===session.context}/>)}
   {!!receipt&&!blocked&&!refresh&&<Text style={s.note} accessibilityLiveRegion="polite">{receipt}</Text>}
   {note.startsWith('Đã xác nhận.')&&<Action title="Tìm phòng" outline onPress={home}/>}
   {note.startsWith('Chưa xác minh')&&<Action title="Về tìm phòng" outline onPress={home}/>}
   </ScrollView>
   <Composer chat={chat}/>
  </View>
   <ClarificationSheets chat={chat}/>
   {sheet==='scope'&&<SourceSheet chat={chat}/>}
   {sheet==='erase'&&<EraseSheet chat={chat}/>}
 </View>
}
