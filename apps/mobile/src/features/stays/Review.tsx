import {SafeAreaView} from 'react-native-safe-area-context'
import {Modal,ScrollView,Text,View} from 'react-native'
import {useEffect,useRef,useState} from 'react'
import {session} from '../../core/session/native'
import type {StayIntent} from '../../core/session/session'
import {selectedPage} from '../../data/selected-page'
import {invalidate} from '../../data/stays.api'
import {store} from '../../data/store'
import {resultSchema} from '../../domain/catalog'
import type {Stay} from '../../domain/stay'
import {Action} from '../../shared/ui/Action'
import {catalogImage} from '../../shared/ui/RoomPhoto'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {Field} from './components/Field'
import {SavedRoomItem} from './components/SavedRoomItem'
import {Summary} from './components/StaySummary'
import {key,message,queryList} from './stay-queries'

type Props={close:()=>void,open:(stay:Stay)=>void}
export function Review({ids,close,open}:Props&{ids:string[]}){
  const [label,setLabel]=useState('Kỳ nghỉ của tôi'),[error,warn]=useState(''),[busy,wait]=useState(false)
  const updateTarget=session.origin?.update?session.origin:undefined
  const [choices,setChoices]=useState<Stay[]>([]),[target,pick]=useState<Stay>()
  const [result,setResult]=useState<ReturnType<typeof resultSchema.parse>>()
  const ctx=useRef(session.context).current,uid=useRef(session.port.uid()).current
  const [pending,restore]=useState<StayIntent|null>()
  const [retry,reset]=useState(0)
  useEffect(()=>{
    let live=true
    async function prepare(){
      const old=await session.pendingStay()
      if(!live)return
      restore(old)
      if(old)return
      if(!ctx||!uid||!ids.length)throw Error('RESULT_SET_EXPIRED')
      const scope={uid,generation:session.generation}
      const rows=await queryList(scope)
      if(!live)return
      if(updateTarget){
        const selected=rows.find(r=>r.id===updateTarget.id)
        if(!selected||selected.revision!==updateTarget.revision)throw Error('VERSION_STALE')
        pick(selected);setLabel(selected.label);setChoices([selected])
      }else setChoices(rows.filter(row=>row.criteria.locationId===ctx.criteria.locationId&&
        row.criteria.checkIn===ctx.criteria.checkIn&&row.criteria.checkOut===ctx.criteria.checkOut))
      const view=store.getState().browse
      if(view.contextId===ctx.id&&view.result?.contextRevision===ctx.revision&&!view.dirty&&
        Date.parse(view.result.expiresAt)>Date.now()&&ids.every(id=>view.result!.items.some(i=>i.room.id===id))){
        setResult(view.result);return
      }
      const page=await selectedPage(ctx,ids,()=>live)
      if(live)setResult(page)
    }
    void prepare().catch(e=>{if(live)warn(message(e))})
    return ()=>{live=false}
  },[retry])
  async function save(){
    if(busy||pending===undefined||session.port.uid()!==uid)return
    if(!pending&&(!ctx||!result||session.context!==ctx||Date.parse(result.expiresAt)<=Date.now())){
      warn(message(Error('RESULT_SET_EXPIRED')));return
    }
    wait(true)
    const intent:StayIntent=pending??{
      path:target?'stays/'+target.id:'stays',method:target?'PATCH':'POST',key:target?undefined:key(),
      rooms:ids.map(id=>{
        const {room,hotelName}=result!.items.find(i=>i.room.id===id)!
        return {name:room.name,hotel:hotelName,imageId:catalogImage(room)?.id}
      }),
      criteria:ctx!.criteria,names:ids.map(id=>result!.items.find(i=>i.room.id===id)!.room.name),
      body:{...(target?{expectedRevision:target.revision}:{}),contextId:ctx!.id,contextRevision:ctx!.revision,
        resultSetId:result!.resultSetId,candidateRoomIds:ids,label:label.trim()}}
    try{
      const row=await session.submitStay<Stay>(intent,!!pending)
      if(session.port.uid()!==uid)return
      store.dispatch(invalidate(row.id))
      open(row)
    }catch(e){
      const old=await session.pendingStay().catch(()=>intent)
      if(session.port.uid()!==uid)return
      restore(old);warn(message(e));wait(false)
      if(!old&&pending)reset(v=>v+1)
    }
  }
  return <Modal visible animationType="slide" onRequestClose={()=>{if(!busy)close()}}>
    <SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:12}}>
        <Text accessibilityRole="header" style={s.title}>Lưu phương án</Text>
        {pending?<><Text style={s.bad}>Chưa nhận xác nhận cho lần lưu trước</Text><Text style={s.name}>{pending.body.label}</Text><Summary criteria={pending.criteria}/>{pending.body.candidateRoomIds.map((id,i)=><SavedRoomItem key={id} id={id} room={pending.rooms?.[i]??pending.names[i]}/>)}<Text style={s.note}>Chỉ gửi lại yêu cầu cũ. Không tạo bản lưu mới.</Text></>:<>
        {ctx&&<Summary criteria={ctx.criteria}/>}
        <View style={s.panel}>
          <Text style={s.label}>{ids.length} phương án · Chưa giữ phòng</Text>
          {result?ids.map(id=>{
            const item=result.items.find(i=>i.room.id===id)!
            return <SavedRoomItem key={id} id={id} room={{name:item.room.name,hotel:item.hotelName,imageId:catalogImage(item.room)?.id}}/>
          }):!error&&<Text>Đang kiểm tra phòng…</Text>}
        </View>
        {choices.length>0&&<View style={s.panel}>
          <Text style={s.label}>Lưu vào kỳ nào?</Text>
          {!updateTarget&&<Action selected={!target} disabled={busy} title="Tạo bản lưu mới" onPress={()=>{pick(undefined);setLabel('Kỳ nghỉ của tôi')}}/>}
          {choices.map(row=><Action key={row.id} disabled={busy} title={row.label} selected={target?.id===row.id}
            onPress={()=>{pick(row);setLabel(row.label)}}/>)}
          {target&&<Text style={s.label}>Thay {target.candidateRoomIds.length} phương án của {target.label} bằng {ids.length} phương án ở trên.</Text>}
          {!!target&&<Text style={s.note}>Thay thế nhu cầu và các phương án của kỳ đã chọn. Đặt phòng liên kết không thay đổi.</Text>}
        </View>}
        <Field title="Tên kỳ lưu trú" value={label} change={v=>{if(!busy)setLabel(v)}}/></>}
        {!!error&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
        <Action solid title={busy?'Đang lưu…':pending?'Gửi lại yêu cầu cũ':'Xác nhận lưu'} disabled={busy||(!pending&&(!label.trim()||!result))} onPress={()=>void save()}/>
        <Action outline title="Quay lại" disabled={busy} onPress={close}/>
      </ScrollView>
    </SafeAreaView>
  </Modal>
}
