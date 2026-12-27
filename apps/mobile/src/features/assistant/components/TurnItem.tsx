import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Text,View} from 'react-native'
import {session} from '../../../core/session/native'
import {Action} from '../../../shared/ui/Action'
import {Rise} from '../../../shared/ui/Rise'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {RequestDraft} from '../../requests/RequestDraft'
import {SaveTrip} from '../../trips/SaveTrip'
import {WeatherEntry} from '../../weather/WeatherEntry'
import type {RoomPick} from '../../../domain/catalog'
import {styles} from '../assistant.styles'
import {meta} from '../criteria-text'
import type {AssistantModel} from '../hooks/useAssistant'
import type {Turn} from '../turn'
import {turnView} from '../turn-view'
import {CopyMessage} from './CopyMessage'
import {ForecastLine} from './ForecastLine'
import {Cards} from './RoomCards'
import {StayChoices} from './StayChoices'
import {Thinking,useThinking} from './Thinking'
import {Trip} from './Trip'
import {TurnProposal} from './TurnProposal'
import {WeatherAdvice} from './WeatherAdvice'
import {TurnQuestion} from './TurnQuestion'

export function TurnItem({row,chat}:{row:Turn,chat:AssistantModel}){
 const view=turnView(row,chat),{thinking,at}=useThinking(row)
 const {abandoned,active,blocked,booking,clock,conflict,ctx,current,detail,epoch,hidden,history,home,lastTop,pending,
   retry,run,send,stop,turns,x}=chat
 const {ackText,ads,copyText,displayCriteria,expired,fresh,oldLabel,p,permits,r,recorded,updated,validUntil}=view
 const openRoom=(id:string,review:boolean,rooms?:RoomPick[])=>void run(n=>detail(id,n,review,rooms))
 const dates=displayCriteria?meta(displayCriteria):ctx?.revision===row.contextRevision?meta(x):'Giá ghi nhận theo tiêu chí trước đó'
 // Buttons that speak for the guest work on the newest answer only.
 const ask=!pending&&!active&&!retry&&!blocked&&!conflict&&row===turns.at(-1)&&ctx===session.context&&ctx?.revision===row.contextRevision?
   (phrase:string)=>void run(n=>send(n,undefined,phrase)):undefined
 // Counting must never delay or block the guest.
 const tapped=(campaignId:string)=>void session.request('assistant/turns/'+row.id+'/sponsored-click','POST',{campaignId}).catch(()=>{})
 return <Rise gap={10} onLayout={row===turns.at(-1)?e=>{lastTop.current=e.nativeEvent.layout.y}:undefined}>
   <Text style={[styles.body,styles.bubble]}>{row.userText}</Text>
   <CopyMessage value={row.userText} valid={()=>current(epoch.current)&&ctx===session.context}/>
   {row.state==='PROCESSING'&&row.id===abandoned?<Text style={s.note}>Đã ngừng kiểm tra. Chưa xác minh kết quả.</Text>:thinking?<View style={[s.row,{flexWrap:'nowrap'}]}><Thinking at={at}/>
     {row.state==='PROCESSING'&&<Action title="Dừng" outline disabled={pending} onPress={()=>void run(async n=>{await stop();if(ctx)await history(ctx,n)})}/>}</View>:
     !r?<Text style={s.note}>{row.state==='CANCELLED'?'Đã dừng.':row.state==='STALE'?'Nhu cầu đã thay đổi.':'Chưa có kết quả. Bạn thử lại nhé.'}</Text>:
     <>
       <View style={styles.line}><View style={{borderRadius:14,backgroundColor:c.brand,padding:5}}><Icon name="creation-outline" color={c.canvas} size={15}/></View><Text style={s.label}>TraVi</Text></View>
       {updated&&<Text style={s.note}>{row.response.summary}</Text>}
       {!!ackText&&<Text style={s.label}>{ackText}</Text>}
       <Text style={styles.body}>{r.summary}</Text>
       {!!r.summary&&<CopyMessage value={copyText} valid={()=>current(epoch.current)&&ctx===session.context}/>}
       {!fresh&&<Text style={s.note}>{oldLabel}</Text>}
       {!fresh&&!recorded&&!!displayCriteria&&r.roomCards.length>0&&<Text style={s.note}>{meta(displayCriteria)}</Text>}
       {!blocked&&validUntil<=Math.max(clock,Date.now())&&row===turns.at(-1)&&(r.trip?<Action outline icon="refresh" title="Cập nhật lịch và giá" disabled={pending} onPress={()=>void run(n=>send(n,undefined,row.userText))}/>:<Action outline title="Kết quả đã cũ · Tìm lại" onPress={home}/>)}
       {expired&&fresh&&<Text style={s.note}>Đề xuất không còn hiệu lực. Hãy kiểm tra lại nhu cầu.</Text>}
       {/* A change that needs no confirmation is being applied. Its card shows only if that failed. */}
       {p&&!expired&&fresh&&hidden!==row.id&&!(p.requiresConfirmation===false&&pending)&&<TurnProposal row={row} chat={chat} view={view}/>}
       {r.stays?.length>0&&<StayChoices items={r.stays} choose={ask}/>}
       {r.advice?.length>0&&<WeatherAdvice items={r.advice}/>}
       {r.request&&ctx?.scope.bookingId===r.request.bookingId&&<RequestDraft draft={r.request} turnId={row.id}/>}
       {!!r.trip?.note&&<Text style={styles.body}>{r.trip.note}</Text>}
       <Cards ads={r.trip&&!fresh?[]:ads} live={fresh} tapped={tapped} cards={r.roomCards} response={r} question={r.trip?'':row.userText}
         can={(type,id)=>fresh&&!ctx?.scope.bookingId&&(!!updated||permits(type,id))}
         go={openRoom} dates={dates}/>
       {r.trip&&<Trip trip={r.trip} save={<SaveTrip turnId={row.id}/>} change={ask}/>}
       {r.evidence.map((e:any)=>e.kind==='WEATHER'?<View key={e.id} style={s.panel}>
         <Text style={s.label}>Khả năng mưa theo ngày</Text>
         {e.excerpt.split('\n').map((line:string)=><ForecastLine key={line} line={line}/>)}
         <Text style={s.note}>{r.warnings.join(' · ')} · {new Date(e.observedAt).toLocaleString('vi-VN')}</Text>
         {fresh&&x&&ctx&&permits("VIEW_WEATHER",x.locationId)&&<WeatherEntry context="Theo nhu cầu đang hỏi" origin={{kind:'public',id:ctx.id,version:ctx.revision,locationId:x.locationId,checkIn:x.checkIn,checkOut:x.checkOut}}/>}
       </View>:e.kind==='BOOKING'&&fresh&&ctx?.scope.bookingId===e.resourceId&&permits('OPEN_BOOKING',e.resourceId)?<Action key={e.id} title="Chi tiết đặt phòng" outline onPress={()=>booking(e.resourceId)}/>:null)}
       {fresh&&!updated&&r.status==='NEEDS_INPUT'&&<TurnQuestion row={row} chat={chat} view={view}/>}
       {fresh&&r.status==='DEGRADED'&&<View style={[s.panel,{backgroundColor:c.warningTint}]}><Text style={s.label}>Chưa có kết quả mới</Text><Text style={s.note}>Nhu cầu của bạn vẫn được giữ nguyên.</Text><Action title="Về tìm phòng" outline onPress={home}/></View>}
     </>}
 </Rise>
}
