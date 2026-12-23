import {WeatherEntry} from '../sl05/Weather'
import {ActiveBooking,Decision,formOf} from './Scope'
import {issueQuote} from '../sl04/data'
import {Journal,type Booking} from '../sl04/journal'
import {signature} from '../sl02/model'
import {selectedPage} from '../sl02/selectedPage'
export {selectedPage}
import {Transactions,RecoveryCard} from '../sl04/Transactions'
import type {OpenFlow} from '../sl04/data'
import {StackHeader} from '../sl01/Headers'
import {ConfirmDialog,Recheck,SavedRoomItem} from './StayUI'
import type {SavedRoom} from '../sl01/session'
import type {Room} from '../sl02/model'
import {catalogImage} from '../sl02/ui'
import React,{useEffect,useRef,useState} from 'react'
import {BackHandler,Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {session} from '../sl01/native'
import {validateDraft,type Criteria} from '../sl01/session'
import {store,browse,search,changeScope,comparison,scopeDraft} from '../sl01/state'
import {vnd} from '../sl01/vi'
import {Action,c,dates,s,labels} from '../sl02/ui'
import {Sheet} from '../sl02/Sheet'
import {staysApi,invalidate} from './api'
import {transport,type StayIntent,type Context} from '../sl01/session'
import {resultSchema,type Result} from '../sl02/model'

export type Stay={watchId:string|null,id:string,label:string,criteria:Criteria,revision:number,candidatesNeedRefresh:boolean,
  candidateRoomIds:string[],linkedBookingId:string|null,updatedAt:string}
type Scope={uid:string,generation:number}
async function queryList(scope:Scope){
  const response=await store.dispatch(staysApi.endpoints.list.initiate(scope,{subscribe:false,forceRefetch:true}))
  if(!response.data||response.error)throw Error((response.error as {code?:string})?.code??'invalid')
  return response.data
}
async function queryDetail(scope:Scope,id:string){
  const response=await store.dispatch(staysApi.endpoints.detail.initiate({...scope,id},{subscribe:false,forceRefetch:true}))
  if(!response.data||response.error)throw Error((response.error as {code?:string})?.code??'invalid')
  return response.data
}


type Props={close:()=>void,open:(stay:Stay)=>void}
const key=()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2).padEnd(12,'0')
const cacheKey=(uid:string)=>'stays.v1.'+uid
const message=(e:unknown)=>{
  switch((e as Error)?.message){
    case 'STAY_HAS_BOOKING':return 'Kỳ này có lịch sử đặt phòng nên không thể xóa.'
    case 'VERSION_STALE':case 'CONTEXT_STALE':return 'Dữ liệu đã thay đổi. Hãy tải lại trước khi sửa.'
    case 'ROOM_NOT_IN_RESULTS':case 'RESULT_SET_EXPIRED':return 'Kết quả đã hết hạn. Hãy tìm lại phòng.'
    case 'FORBIDDEN':case 'NOT_FOUND':return 'Kỳ lưu trú không còn khả dụng.'
    default:return 'Chưa nhận được xác nhận. Kiểm tra kết nối và thử lại.'
  }
}
function Summary({criteria:x}:{criteria:Criteria}){
  return <View style={{gap:4}}>
    <Text style={s.name}>{dates(x.checkIn??'',x.checkOut??'')}</Text>
    <Text style={s.note}>{x.guests} khách · {x.budgetTotalVnd===null?'Chưa giới hạn ngân sách':vnd(x.budgetTotalVnd)+' toàn kỳ'}</Text>
  </View>
}
function Field({title,value,change,numeric=false}:{title:string,value:string,change:(v:string)=>void,numeric?:boolean}){
  return <View style={{gap:6}}><Text style={s.label}>{title}</Text>
    <TextInput accessibilityLabel={title} style={s.input} value={value} maxLength={80}
      keyboardType={numeric?'number-pad':'default'} onChangeText={change}/></View>
}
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
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:16}}>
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
function syncForm(criteria:Criteria){
  store.dispatch(search.actions.edit(formOf(criteria)))
  store.dispatch(search.actions.sync({context:session.context??null,status:'ready'}))
  store.dispatch(browse.actions.change({dirty:true}))
}
export function Stays({transaction,loaded,position,stayId,editing,route,recover,retry,home,chat,top}:{transaction?:OpenFlow,loaded?:()=>void,position?:{booked?:boolean},retry?:()=>void,stayId?:string,editing?:boolean,route?:(id?:string,edit?:boolean)=>void,recover?:()=>void,top?:()=>void,home:()=>void,chat:()=>void}){
  const uid=session.port.uid()!,owner=session.user?.id??session.privateCache.get('offlineOwner.'+uid)
  const generation=session.generation
  const [booked,segment]=useState(position?.booked??false)
  const [rows,setRows]=useState<Stay[]>([]),[current,show]=useState<Stay>()
  const [mode,setMode]=useState<'view'|'edit'|'delete'>('view'),[error,warn]=useState('')
  const [offline,stamp]=useState(''),[busy,wait]=useState(true),[names,setNames]=useState<Record<string,SavedRoom|string>>({})
  const [draft,edit]=useState<ReturnType<typeof formOf>>()
  const token=useRef(key()),alive=useRef(true)
  const valid=()=>alive.current&&session.port.uid()===uid&&session.generation===generation&&(session.user?.id??session.privateCache.get('offlineOwner.'+uid))===owner
  const scope={uid,generation}
  const [calendar,chooseDate]=useState(false),[submitted,validate]=useState(false)
  const [conflict,compare]=useState<Criteria>(),[recovery,pending]=useState(false)
  const editContext=useRef(session.context)
  const budgetInput=useRef<TextInput>(null)
  const issues=draft&&validateDraft(draft).errors
  const dateError=!!draft&&(!draft.checkIn||!draft.checkOut||issues?.checkIn||issues?.checkOut)
  const draftKey=(id:string)=>'draft.'+uid+'.'+id
  const write=(k:string,v:string|null)=>session.savePrivate(uid,generation,k,v)
  async function cache(items:Stay[],roomNames=names){
    if(!valid())return
    const time=Date.now()
    await write(cacheKey(uid),JSON.stringify({owner,items,names:roomNames,time})).catch(()=>{})
  }
  const initialDraft=useRef('')
  const [leaving,leave]=useState(false)
  const deleting=useRef(false)
  const [remove,askRemove]=useState<string>()
  const [linked,setLinked]=useState<Booking>()
  const [decision,decide]=useState('')

  const [unavailable,setUnavailable]=useState<Room>()
  const active=linked?.status==='PENDING'||linked?.status==='CONFIRMED'
  const pendingLink=!!current?.linkedBookingId&&!linked
  useEffect(()=>{
    let live=true
    setLinked(undefined)
    if(current?.linkedBookingId&&!offline){
      void session.request<Booking>('bookings/'+current.linkedBookingId).then(b=>{
        if(live&&valid()&&b.id===current.linkedBookingId&&b.stayId===current.id)setLinked(b)
      }).catch(()=>{})
    }
    return ()=>{live=false}
  },[current,offline])
  async function removeRoom(){
    if(!current||!remove||busy||offline||!valid()||deleting.current)return
    const ids=current.candidateRoomIds.filter(id=>id!==remove)
    if(!ids.length||ids.length+1!==current.candidateRoomIds.length)return
    deleting.current=true
    wait(true);warn('')
    try{
      const ctx=await session.stayContext(current.criteria,current.id)
      if(!valid())return
      const row=await session.request<Stay>('stays/'+current.id,'PATCH',{
        expectedRevision:current.revision,contextId:ctx.id,contextRevision:ctx.revision,
        resultSetId:null,candidateRoomIds:ids,label:current.label})
      if(!valid())return
      if(row.id!==current.id||row.revision!==current.revision+1||JSON.stringify(row.candidateRoomIds)!==JSON.stringify(ids))throw Error('network')
      const items=[row,...rows.filter(r=>r.id!==row.id)]
      store.dispatch(invalidate(row.id))
      setRows(items);show(row);askRemove(undefined);await cache(items)
    }catch{
      if(!valid())return
      askRemove(undefined)
      store.dispatch(invalidate(current.id))
      await load()
      if(valid()){warn('Đối chiếu danh sách mới nhất trước khi bỏ phòng. Nếu phòng vẫn còn, hãy chọn lại.');top?.()}
    }finally{deleting.current=false;if(valid())wait(false)}
  }
  function independent(){
    if(!current)return
    decide('');changeScope(undefined,formOf(current.criteria));home()
  }
  async function enter(action:'chat'|'search'|'detail'|'quote'|'replace',roomId?:string){
    if(!current||busy||offline||!valid())return
    wait(true);warn('');setUnavailable(undefined)
    try{
      if(action==='quote'&&await new Journal(session).read()){transaction?.('result');return}
      const latest=await queryDetail(scope,current.id)
      if(!valid())return
      if(latest.revision!==current.revision)throw Error('VERSION_STALE')
      if(action==='quote'&&latest.linkedBookingId){
        const b=await session.request<Booking>('bookings/'+latest.linkedBookingId)
        if(!valid())return
        if(b.id!==latest.linkedBookingId||b.stayId!==latest.id)throw Error('VERSION_STALE')
        setLinked(b)
        if(b.status==='PENDING'||b.status==='CONFIRMED'){decide('active');return}
      }
      const update=action==='replace'
      const origin={id:current.id,label:current.label,criteria:current.criteria,revision:current.revision,roomId,update}
      const draft=session.origin?.id===current.id&&session.origin.revision===current.revision&&!session.origin.roomId?store.getState().search.localDraft:scopeDraft(current.id,current.revision)
      const value=action==='chat'||action==='search'?draft??formOf(current.criteria):formOf(current.criteria)
      changeScope(origin,value)
      if(action==='search'||update){home();return}
      await session.sync(action==='chat'?validateDraft(value).criteria??current.criteria:current.criteria,current.id)
      if(!valid()||session.origin!==origin)return
      const ctx=session.context!
      store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
      if(action==='chat'){chat();return}
      if(!roomId||!transaction)return
      const page=await selectedPage(ctx,[roomId],valid)
      if(!valid()||session.context!==ctx)return
      if(action==='quote'){await issueQuote(roomId,transaction);return}
      const key=signature(ctx.criteria)
      store.dispatch(comparison.actions.choose({ids:[],fingerprint:key,resultSetId:page.resultSetId}))
      store.dispatch(browse.actions.change({result:page,key,roomId,contextId:ctx.id,page:'room',origin:'results',dirty:false,ready:false}))
      home()
    }catch(e){
      if(!valid())return
      const code=(e as Error).message
      if(code==='ACTIVE_BOOKING_EXISTS'){decide('active');return}
      if(code==='VERSION_STALE'||code==='CONTEXT_STALE'){decide('stale');return}
      if(code==='ROOM_NOT_IN_RESULTS'||code==='AVAILABILITY_CHANGED'){
        if(roomId)try{
          const room=await session.request<Room>('rooms/'+roomId)
          if(valid()&&room.id===roomId)setUnavailable(room)
        }catch{}
        if(valid())decide('unavailable')
        return
      }
      if(code!=='obsolete'){warn(message(e));top?.()}
    }finally{if(valid())wait(false)}
  }
  async function startEdit(item:Stay){
    const raw=await session.port.load(draftKey(item.id)).catch(()=>null)
    let local
    try{local=JSON.parse(raw??'null')}catch{}
    if(!valid())return
    editContext.current=session.context
    initialDraft.current=JSON.stringify(local?.draft??formOf(item.criteria))
    edit(local?.draft??formOf(item.criteria));setMode('edit');validate(false)
    if(local?.draft){
      if(local.revision!==item.revision)compare(item.criteria)
      warn('Bản nháp trên thiết bị, chưa đồng bộ.')
    }
  }
  async function load(){
    wait(true);warn('');show(undefined);setRows([]);setNames({});stamp('');setMode('view');compare(undefined)
    try{
      if(!session.user)throw Error('network')
      if(stayId&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(stayId))throw Error('NOT_FOUND')
      const item=stayId?await queryDetail(scope,stayId):undefined
      const items=await queryList(scope)
      if(!valid())return
      const old=await session.port.load(cacheKey(uid)).catch(()=>null)
      let previous:Record<string,SavedRoom|string>={}
      try{const data=JSON.parse(old??'null');if(data?.owner===owner)previous=data.names??{}}catch{}
      const roomNames:Record<string,SavedRoom|string>={}
      for(const id of new Set(items.flatMap(row=>row.candidateRoomIds))){
        if(!valid())return
        if(typeof previous[id]==='object'&&(previous[id] as SavedRoom).hotel)roomNames[id]=previous[id]
        else try{
          if(previous[id])roomNames[id]=previous[id]
          const room=await session.request<Room>('rooms/'+id)
          if(!valid())return
          if(room.id!==id||!room.name)continue
          const info={name:room.name,hotel:'',imageId:catalogImage(room)?.id}
          roomNames[id]=info
          if(!valid())return
          const hotel=await session.request<{id:string,name:string}>('hotels/'+room.hotelId)
          if(hotel.id===room.hotelId)info.hotel=hotel.name
        }catch(e){if(!valid())return}
      }
      if(!valid())return
      setNames(roomNames);setRows(items);show(item)
      if(item&&editing)await startEdit(item)
      await cache(items,roomNames)
      if(valid())pending(!!await session.pendingStay())
    }catch(e){
      if(!valid())return
      if(!transport(e)){
        if((e as Error).message==='NOT_FOUND'||(e as Error).message==='FORBIDDEN'){
          await write(cacheKey(uid),null).catch(()=>{})
          if(stayId)await write(draftKey(stayId),null).catch(()=>{})
        }
        warn((e as Error).message==='NOT_FOUND'||(e as Error).message==='FORBIDDEN'?message(e):'Không tải được kỳ lưu trú. Vui lòng thử lại.');return
      }
      const raw=await session.port.load(cacheKey(uid)).catch(()=>null)
      if(!valid())return
      try{
        const saved=JSON.parse(raw??'null')
        if(!saved||saved.owner!==owner)throw Error()
        const time=new Date(saved.time).toLocaleString('vi-VN')
        setRows(saved.items);setNames(saved.names??{});stamp(time)
        if(stayId){
          const item=saved.items.find((x:Stay)=>x.id===stayId)
          if(!item){warn('Kỳ này chưa có trên thiết bị.');return}
          show(item)
          if(editing)await startEdit(item)
        }
      }catch{warn(message(e));stamp('chưa có bản lưu')}
    }finally{if(valid())wait(false)}
  }
  useEffect(()=>{alive.current=true;void load();return ()=>{alive.current=false}},[stayId,editing,uid,generation])
  useEffect(()=>{top?.()},[current?.id,mode==='edit'])
  useEffect(()=>{
    if(busy)return
    const frame=requestAnimationFrame(()=>loaded?.())
    return ()=>cancelAnimationFrame(frame)
  },[busy])
  function back(){
    if(!busy&&mode==='edit'&&draft&&JSON.stringify(draft)!==initialDraft.current){
      leave(true)
      return true
    }
    return exitScreen()
  }
  function exitScreen(){
    leave(false)
    if(busy)return true
    warn('')
    if(mode==='edit'&&route)route(current?.id)
    else if(mode!=='view')setMode('view')
    else if(stayId&&route)route()
    else if(current)show(undefined)
    else return false
    return true
  }
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',back);return ()=>sub.remove()})
  async function detail(item:Stay){
    if(route){route(item.id);return}
    wait(true);warn('')
    try{
      const fresh=offline?item:await queryDetail(scope,item.id)
      if(valid()){show(fresh);token.current=key()}
    }catch(e){warn(message(e))}finally{wait(false)}
  }
  async function mutate(action:'edit'|'delete'){
    if(!current||busy||!valid()||offline)return
    wait(true);warn('')
    const path='stays/'+current.id,expectedRevision=current.revision
    try{
      if(action==='delete'){
        const reply=await session.request<{ok:boolean}>(path,'DELETE',{expectedRevision},token.current)
        if(!reply.ok||!valid())throw Error()
        const next=rows.filter(r=>r.id!==current.id)
        store.dispatch(invalidate(current.id))
        await write(draftKey(current.id),null).catch(()=>{})
        if(!valid())return
        if(session.origin?.id===current.id){
          changeScope()
          store.dispatch(search.actions.sync({context:null,status:'idle'}))
          store.dispatch(browse.actions.clear())
        }
        setRows(next);show(undefined);setMode('view');await cache(next);route?.()
        return
      }
      const criteria=draft&&validateDraft(draft).criteria
      if(!criteria?.checkIn||!criteria.checkOut){warn('Kiểm tra ngày nhận, trả phòng và ngân sách.');return}
      if(action==='edit')await write(draftKey(current.id),JSON.stringify({draft,revision:expectedRevision}))
      if(!valid())return
      const active=session.context
      if(action==='edit'&&active?.scope.stayId===current.id&&active!==editContext.current){
        compare(active.criteria);editContext.current=active
        warn('Tiêu chí đã thay đổi trong khi bạn sửa.');top?.();return
      }
      const ctx=await session.stayContext(criteria,current.id)
      if(!valid())return
      const updated=await session.request<Stay>(path,'PATCH',{expectedRevision,contextId:ctx.id,contextRevision:ctx.revision,
        candidateRoomIds:current.candidateRoomIds,resultSetId:null,label:current.label})
      if(!valid()||updated.id!==current.id)throw Error('obsolete')
      const next=[updated,...rows.filter(r=>r.id!==updated.id)]
      store.dispatch(invalidate(current.id))
      await write(draftKey(current.id),null).catch(()=>{})
      if(!valid())return
      setRows(next);warn('');show(updated);setMode('view');await cache(next);route?.(updated.id)
    }catch(e){
      if(!valid())return
      warn(message(e));if(action!=='delete')top?.()
      if(action==='edit'&&(e as Error).message==='VERSION_STALE'){
        try{
          const latest=await queryDetail(scope,current.id)
          if(valid()){show(latest);compare(latest.criteria)}
        }catch(error){warn(message(error))}
      }
      if(action==='edit'&&(e as Error).message==='CONTEXT_STALE'){
        editContext.current=session.context
        compare(session.context?.criteria)
      }
    }finally{if(valid())wait(false)}
  }
  async function saveEdit(){
    if(!current||!draft||conflict||busy)return
    validate(true)
    if(dateError){chooseDate(true);return}
    if(issues?.budgetTotalVnd){budgetInput.current?.focus();return}
    if(!offline)return mutate('edit')
    try{
      await write(draftKey(current.id),JSON.stringify({draft,revision:current.revision}))
      if(valid()){setMode('view');route?.(current.id)}
    }catch{warn('Không thể lưu nháp.')}
  }
  if(!valid())return <Text>Phiên đã thay đổi. Vui lòng đăng nhập lại.</Text>
  if(stayId&&!current)return <View style={{gap:12}}>
    <Text accessibilityRole="alert">{busy?'Đang mở kỳ lưu trú…':error||'Kỳ lưu trú không còn khả dụng.'}</Text>
    <Action title="Về danh sách" onPress={()=>route?.()}/>
    {!busy&&<Action title="Tải lại" onPress={()=>void load()}/>}
  </View>
  return <View style={{gap:14}}>
    {current&&<StackHeader title={mode==='edit'?'Sửa kỳ lưu trú':current.label} busy={busy} back={back}/>}
    {leaving&&<ConfirmDialog title="Rời màn hình sửa?" action="Rời màn hình" keep="Tiếp tục sửa" busy={busy} cancel={()=>leave(false)} confirm={exitScreen}>
      <Text style={s.note}>Thay đổi chưa lưu sẽ mất. Bản nháp đã lưu trên thiết bị vẫn được giữ.</Text>
    </ConfirmDialog>}
    {mode==='delete'&&current&&<ConfirmDialog title="Xóa kỳ đã lưu?" action="Xác nhận xóa" keep="Hủy"
      busy={busy} error={error} cancel={back} confirm={async()=>{
        if(deleting.current)return
        deleting.current=true
        try{await mutate('delete')}finally{deleting.current=false}
      }}>
      <Text style={s.label}>{current.label}</Text><Summary criteria={current.criteria}/>
      <Text style={s.note}>Thao tác này sẽ dừng theo dõi kỳ lưu trú và không thể hoàn tác.</Text>
    </ConfirmDialog>}
    {recovery&&!offline&&<Action outline title="Kiểm tra lần lưu chưa xác nhận" onPress={()=>recover?.()}/>}
    {!!offline&&<Text style={s.note}>Ngoại tuyến · {offline}. Chỉ sửa nháp trên thiết bị.</Text>}
    {!!error&&mode!=='delete'&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
    {busy&&<Text accessibilityLiveRegion="polite">Đang cập nhật…</Text>}
    {current?<View style={{gap:14}}>
      {mode==='edit'&&draft?<>
        {conflict&&<View style={s.panel}>
          <Text style={s.label}>Bản mới trên máy chủ</Text><Summary criteria={conflict}/>
          <Text style={s.label}>Bản nháp của bạn</Text>
          <Text>{dates(draft.checkIn,draft.checkOut)} · {draft.budgetTotalVnd?vnd(+draft.budgetTotalVnd):'Chưa giới hạn'}</Text>
          <Action outline title="Tiếp tục sửa bản nháp" onPress={()=>{compare(undefined);warn('Kiểm tra lại trước khi lưu.')}}/>
          <Action title="Bỏ nháp, dùng bản máy chủ" onPress={async()=>{
            await write(draftKey(current.id),null)
            initialDraft.current=JSON.stringify(formOf(conflict));edit(formOf(conflict));compare(undefined);warn('');validate(false)
          }}/>
        </View>}
        <Text style={s.label}>Ngày nhận và trả phòng</Text>
        <Action outline icon="calendar" title={dates(draft.checkIn,draft.checkOut)} disabled={busy} onPress={()=>chooseDate(true)}/>
        {submitted&&!!dateError&&<Text accessibilityRole="alert" style={s.bad}>Chọn đủ ngày hợp lệ. Ngày trả phải sau ngày nhận.</Text>}
        {calendar&&<Sheet kind="dates" value={draft} close={()=>chooseDate(false)} apply={v=>{
          edit({...draft,checkIn:v.checkIn,checkOut:v.checkOut});chooseDate(false)
        }}/>}
        <Text style={s.label}>Ngân sách toàn kỳ (₫)</Text>
        <TextInput ref={budgetInput} accessibilityLabel="Ngân sách toàn kỳ (₫)" style={s.input} editable={!busy}
          keyboardType="number-pad" value={draft.budgetTotalVnd} onChangeText={budgetTotalVnd=>edit({...draft,budgetTotalVnd})}/>
        {submitted&&issues?.budgetTotalVnd&&<Text style={s.bad} accessibilityRole="alert">{(/^\d+$/.test(draft.budgetTotalVnd)?'Ngân sách quá lớn. Nhập tối đa 9.007.199.254.740.991 ₫.':'Nhập số nguyên không âm, không dùng dấu phân cách.')}</Text>}
        <Text style={s.note}>{draft.guests} khách · {labels(draft.filters.mandatory)||'Không có điều kiện bắt buộc'}. Tìm lại để đổi khách hoặc bộ lọc.</Text>
        {current.linkedBookingId&&<Text>Đặt phòng liên kết không thay đổi.</Text>}
        <Text style={s.note}>Đổi ngày hoặc ngân sách cần kiểm tra lại phòng.</Text>
        <Action solid title={offline?'Giữ bản nháp':'Lưu thay đổi'} disabled={busy||!!conflict} onPress={()=>void saveEdit()}/>
      </>:<>
        <Summary criteria={current.criteria}/>
        <WeatherEntry context={"Theo kỳ "+current.label} origin={{kind:"stay",id:current.id,version:current.revision,locationId:current.criteria.locationId,checkIn:current.criteria.checkIn,checkOut:current.criteria.checkOut}} choose={()=>route?route(current.id,true):void startEdit(current)}/>
        {current.linkedBookingId&&<View style={s.panel}>
          <Text style={s.name}>Đặt phòng liên kết</Text>
          <Text style={s.note}>{linked?({PENDING:'Chờ xác nhận',CONFIRMED:'Đã xác nhận',CANCELLED:'Đã hủy',REJECTED:'Bị từ chối'})[linked.status]:'Chưa xác minh trạng thái'}</Text>
          <Action outline title="Xem đặt phòng" onPress={()=>transaction?.('booking',current.linkedBookingId!)}/>
          {pendingLink&&<Action title="Tải lại trạng thái" disabled={busy||!!offline} onPress={()=>void load()}/>}
        </View>}
        <Text accessibilityRole="header" style={s.name}>Phương án đã lưu · {current.candidateRoomIds.length}</Text>
        {current.candidatesNeedRefresh&&<Recheck/>}
        {current.candidateRoomIds.map((id,i)=>{
          const room=names[id]??'Phương án '+(i+1)
          const name=typeof room==='string'?room:room.name
          const disabled=busy||!!offline
          return <View key={id} style={s.panel}>
            <View style={{flexDirection:'row',alignItems:'center'}}>
              <View style={{flex:1}}><SavedRoomItem id={id} room={room}/></View>
              <Action title="" icon="trash-can-outline" label={'Bỏ '+name} disabled={disabled}
                onPress={()=>current.candidateRoomIds.length===1?decide('last'):askRemove(id)}/>
            </View>
            <Text style={s.note}>{current.candidatesNeedRefresh?'Cần kiểm tra lại':'Chưa giữ phòng · Kiểm tra giá khi xem báo giá'}</Text>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
              <View style={{flexGrow:1,flexBasis:138}}><Action outline title="Xem chi tiết" disabled={disabled} onPress={()=>void enter('detail',id)}/></View>
              <View style={{flexGrow:1,flexBasis:138}}><Action solid title={active?'Đặt thêm phòng':'Xem báo giá'} disabled={disabled||pendingLink} onPress={()=>void enter('quote',id)}/></View>
            </View>
          </View>
        })}
        {remove&&<ConfirmDialog title="Bỏ phương án này?" action="Bỏ phương án" keep="Giữ lại" cancel={()=>askRemove(undefined)} busy={busy} confirm={()=>void removeRoom()}>
          <SavedRoomItem id={remove} room={names[remove]??'Phòng đã chọn'}/>
          <Text style={s.note}>Chỉ bỏ phòng khỏi danh sách đã lưu. Đặt phòng hiện tại không bị hủy.</Text>
        </ConfirmDialog>}
        {decision==='last'&&<Decision title="Đây là phương án cuối" close={()=>decide('')}>
          <Text style={s.note}>{current.linkedBookingId?'Kỳ có lịch sử đặt phòng nên không thể xóa. ':''}Cần giữ ít nhất một phương án.</Text>
          <Action solid title="Tìm phương án thay thế" onPress={()=>{decide('');void enter('replace')}}/>
          {!current.linkedBookingId&&<Action outline title="Xóa cả kỳ" onPress={()=>{decide('');setMode('delete')}}/>}
        </Decision>}
        {decision==='active'&&<ActiveBooking criteria={current.criteria} add={independent} close={()=>decide('')}
          view={()=>{decide('');if(current.linkedBookingId)transaction?.('booking',current.linkedBookingId);else void load()}}/>}
        {(decision==='stale'||decision==='unavailable')&&<Decision title={decision==='stale'?'Kỳ lưu trú đã thay đổi':'Phòng không còn phù hợp với kỳ này'} close={()=>decide('')}>
          {decision==='unavailable'&&unavailable&&<Text style={s.note}>{unavailable.name} · {unavailable.capacity} khách · {unavailable.description}</Text>}
          <Action solid title={decision==='stale'?'Xem kỳ mới nhất':'Tìm phòng khác'} onPress={()=>{decide('');if(decision==='stale')void load();else void enter('search')}}/>
          <Action outline title="Tìm riêng" onPress={independent}/>
        </Decision>}
        {offline?<Action outline title="Kết nối lại" onPress={()=>retry?.()}/>:<Text style={s.note}>Đã đồng bộ · {new Date(current.updatedAt).toLocaleString('vi-VN')}</Text>}
        <Text style={s.note}>{current.watchId?'Đã có theo dõi':'Chưa theo dõi'} · Chưa hỗ trợ dự báo thời tiết</Text>
        <Action solid title="Sửa kỳ lưu trú" disabled={busy} onPress={()=>route?route(current.id,true):void startEdit(current)}/>
        <Action outline title="Tìm lại theo kỳ này" disabled={busy||!!offline} onPress={()=>void enter('search')}/>
        <Action outline title="Tiếp tục với trợ lý" disabled={busy||!!offline} onPress={()=>void enter('chat')}/>
        {current.linkedBookingId?<Text style={s.note}>Kỳ đã liên kết đặt phòng nên không thể xóa.</Text>:
          <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||!!offline}} style={s.action}
            disabled={busy||!!offline} onPress={()=>{warn('');setMode('delete')}}><Text style={[s.bad,{opacity:offline||busy?0.44:1}]}>Xóa kỳ lưu trú</Text></Pressable>}
      </>}
    </View>:<>
      <View style={[s.row,{gap:8}]}>{['Đã lưu','Đã đặt'].map((name,i)=>
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected:booked===!!i}}
          style={[s.action,{flex:1,backgroundColor:booked===!!i?c.brandTint:c.canvas}]}
          onPress={()=>{segment(!!i);if(position)position.booked=!!i}}><Text style={[s.label,{color:booked===!!i?c.brand:c.textSecondary}]}>{name}</Text></Pressable>)}</View>
      {transaction&&<RecoveryCard open={transaction}/>}
      {booked?transaction&&<Transactions kind="list" open={transaction} back={home}/>:<>
      {!busy&&!error&&!rows.length&&!offline&&<><Text style={s.name}>Chưa có kỳ lưu trú đã lưu</Text><Action solid title="Tìm phòng" onPress={home}/></>}
      {rows.map(row=><View key={row.id} style={s.panel}><Text style={s.label}>{row.label}</Text>
        <Summary criteria={row.criteria}/>
        <Text style={s.note}>{row.candidateRoomIds.length} phương án · {row.watchId?'Có theo dõi':'Chưa theo dõi'}</Text>
        {row.candidatesNeedRefresh&&<Recheck/>}
        <Action outline title="Xem chi tiết" disabled={busy} onPress={()=>void detail(row)}/></View>)}
      </>}
      {!booked&&<Action title="Tải lại" disabled={busy} onPress={()=>offline&&retry?retry():void load()}/>}
    </>}
  </View>
}
export function ChatContext({home}:{home:()=>void}){
  const [ctx,setCtx]=useState(session.context)
  const [budget,setBudget]=useState(String(ctx?.criteria.budgetTotalVnd??''))
  const [status,note]=useState(''),[pending,wait]=useState(false)
  const [compare,conflict]=useState(false)
  async function apply(){
    if(!ctx||pending)return
    if(ctx!==session.context){setCtx(session.context);conflict(true);note('Tiêu chí trên máy chủ đã thay đổi.');return}
    const result=validateDraft({...formOf(ctx.criteria),budgetTotalVnd:budget})
    if(!result.criteria){note('Kiểm tra ngân sách và ngày ở.');return}
    wait(true)
    try{
      await session.sync(result.criteria)
      syncForm(result.criteria)
      conflict(false);setCtx(session.context)
      note('Đã đồng bộ tiêu chí tìm phòng. Kỳ đã lưu chỉ đổi khi bạn xác nhận lưu.')
    }catch{
      conflict(ctx!==session.context);setCtx(session.context)
      note('Chưa đồng bộ. Kiểm tra tiêu chí mới nhất trước khi thử lại.')
    }finally{wait(false)}
  }
  return <View style={s.panel}>
    {ctx&&<>
      {compare&&<Text style={s.label}>Bản mới trên máy chủ</Text>}
      <Summary criteria={ctx.criteria}/>
      {compare&&<><Text style={s.label}>Bản nháp của bạn</Text>
        <Action outline title="Bỏ nháp, dùng bản máy chủ" onPress={()=>{
          setBudget(String(ctx.criteria.budgetTotalVnd??''));syncForm(ctx.criteria);conflict(false);note('')
        }}/></>}
      <Field numeric title="Ngân sách toàn kỳ (₫)" value={budget} change={setBudget}/>
      <Action solid title={pending?'Đang đồng bộ…':compare?'Áp lại ngân sách nháp':'Áp dụng cho tìm phòng'} disabled={pending} onPress={()=>void apply()}/>
      {!!status&&<Text accessibilityLiveRegion="polite" style={s.note}>{status}</Text>}
    </>}
    <Text style={s.note}>Trợ lý chưa hỗ trợ trò chuyện trực tiếp.</Text>
    <Action outline title="Sửa tiêu chí tìm phòng" onPress={()=>{store.dispatch(browse.actions.clear());home()}}/>
  </View>
}
