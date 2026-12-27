import {BackHandler,KeyboardAvoidingView,ScrollView,Text,TextInput,View} from 'react-native'
import {useEffect,useState} from 'react'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {localDate} from '../../core/i18n/vi'
import {codeOf,fresh,scope,useInboxQuery,useReplyMutation} from '../../data/support.api'
import {type PartnerRequest,problem,requestNames,requestStatus} from '../../domain/request'
import {Action} from '../../shared/ui/Action'
import {StackHeader} from '../../shared/ui/Headers'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {turnBack} from '../../shared/ui/turn'

function Request({row}:{row:PartnerRequest}){
  const [text,write]=useState(''),[send,{isLoading,error}]=useReplyMutation()
  const answer=(accepted:boolean)=>void send({...scope(),id:row.id,accepted,reply:text.trim()})
  return <View style={[s.panel,{gap:6}]}>
    <Text style={s.label}>{requestNames[row.kind]}</Text>
    <Text style={s.note}>{row.hotelName} · {row.roomName}</Text>
    <Text style={s.note}>{localDate(row.checkIn).slice(0,5)} → {localDate(row.checkOut)} · {row.guests} khách · #{row.bookingId.slice(0,8).toUpperCase()}</Text>
    <Text style={s.label}>{row.message}</Text>
    {row.context.map((line,i)=><Text key={i} style={s.note}>• {line}</Text>)}
    {row.status!=='OPEN'?<Text style={s.note}>{requestStatus[row.status]}: {row.reply}</Text>:<>
      <TextInput accessibilityLabel={'Trả lời '+requestNames[row.kind]} placeholder="Nhập câu trả lời cho khách" placeholderTextColor={c.textSecondary} multiline maxLength={500} value={text} onChangeText={write}
        style={[s.input,{color:c.textPrimary,minHeight:64,textAlignVertical:'top'}]}/>
      <View style={{flexDirection:'row',gap:8}}>
        <View style={{flex:1}}><Action outline title="Từ chối" disabled={isLoading||!text.trim()} onPress={()=>answer(false)}/></View>
        <View style={{flex:1}}><Action solid title="Đồng ý" disabled={isLoading||!text.trim()} onPress={()=>answer(true)}/></View>
      </View></>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.bad}>{problem(codeOf(error))}</Text>}
  </View>
}
/** The hotel reads and answers what guests asked about their bookings. */
export function PartnerInbox({back}:{back:()=>void}){
  const inset=useSafeAreaInsets(),who=scope(),{data,isError,refetch}=useInboxQuery(who,{skip:!who.uid,refetchOnMountOrArgChange:fresh.inbox})
  const leave=()=>{turnBack();back()}
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true});return ()=>sub.remove()})
  return <KeyboardAvoidingView behavior="padding" style={{flex:1,backgroundColor:c.canvas,paddingTop:inset.top,paddingBottom:inset.bottom}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:12,gap:10}}>
      <StackHeader title="Yêu cầu của khách" back={leave}/>
      {data?data.items.length?data.items.map(row=><Request key={row.id} row={row}/>):<Text style={s.note}>Chưa có yêu cầu nào.</Text>:
        isError?<Action outline icon="refresh" title="Thử lại" onPress={()=>void refetch()}/>:<Text style={s.note}>Đang tải…</Text>}
    </ScrollView>
  </KeyboardAvoidingView>
}
