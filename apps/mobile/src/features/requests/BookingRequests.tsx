import {Text,TextInput,View} from 'react-native'
import {useState} from 'react'
import {codeOf,fresh,scope,useAskMutation,useRequestsQuery} from '../../data/support.api'
import type {Booking} from '../../domain/booking'
import {problem,type RequestKind,requestNames,requestStatus} from '../../domain/request'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

const kinds=Object.keys(requestNames) as RequestKind[]
/** Requests of one booking and the hotel's answers. A request never changes the booking by itself. */
export function BookingRequests({booking,ended}:{booking:Booking,ended:boolean}){
  const who=scope(),{data,isError,refetch}=useRequestsQuery({...who,bookingId:booking.id},{skip:!who.uid,refetchOnMountOrArgChange:fresh.requests})
  const [send,{isLoading,error,reset}]=useAskMutation(),[kind,choose]=useState<RequestKind>(),[text,write]=useState('')
  const open=!ended&&(booking.status==='PENDING'||booking.status==='CONFIRMED'),rows=data?.items??[]
  if(!open&&!rows.length)return null
  async function submit(){
    if(!kind||!text.trim())return
    const done=await send({...who,bookingId:booking.id,kind,message:text.trim(),turnId:null})
    if('data' in done){choose(undefined);write('')}
  }
  return <View style={[s.panel,{gap:8}]}>
    <Text accessibilityRole="header" style={s.name}>Yêu cầu cho khách sạn</Text>
    {rows.map(r=><View key={r.id} style={{gap:2,borderTopWidth:1,borderColor:c.divider,paddingTop:6}}>
      <Text style={s.label}>{requestNames[r.kind]}</Text><Text style={s.note}>{r.message}</Text>
      <Text style={[s.note,{color:r.status==='ACCEPTED'?c.success:r.status==='DECLINED'?c.danger:c.textSecondary}]}>{requestStatus[r.status]}</Text>
      {!!r.reply&&<Text style={s.note}>{r.reply}</Text>}
    </View>)}
    {isError&&!data&&<Action outline icon="refresh" title="Tải lại yêu cầu" onPress={()=>void refetch()}/>}
    {open&&<><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
      {kinds.map(k=><Action key={k} small radio title={requestNames[k]} selected={k===kind} disabled={isLoading||rows.some(r=>r.kind===k&&r.status==='OPEN')} onPress={()=>{reset();choose(k===kind?undefined:k)}}/>)}</View>
      {kind&&<><TextInput accessibilityLabel="Nội dung yêu cầu" placeholder="Ví dụ: mình đến lúc 10 giờ sáng" placeholderTextColor={c.textSecondary} multiline maxLength={500} value={text} onChangeText={write} style={[s.input,{color:c.textPrimary,minHeight:72,textAlignVertical:'top'}]}/>
        <Action solid title={isLoading?'Đang gửi…':'Gửi cho khách sạn'} disabled={isLoading||!text.trim()} onPress={()=>void submit()}/>
        <Text style={s.note}>Khách sạn trả lời thì yêu cầu mới có hiệu lực. Ngày và giá của đơn giữ nguyên.</Text></>}</>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.bad}>{problem(codeOf(error))}</Text>}
  </View>
}
