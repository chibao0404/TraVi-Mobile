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
import {store,browse,search} from '../sl01/state'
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
export async function selectedPage(ctx:Context,ids:string[],live:()=>boolean){
  let cursor:string|null=null,first:Result|undefined
  const seen=new Set<string>()
  do{
    if(!live()||session.context!==ctx)throw Error('obsolete')
    const raw:unknown=await session.request('contexts/'+ctx.id+'/search','POST',{expectedRevision:ctx.revision,cursor,limit:20})
    const page:Result=resultSchema.parse(raw)
    if(session.context!==ctx||page.contextRevision!==ctx.revision||Date.parse(page.expiresAt)<=Date.now()||
       (first&&page.resultSetId!==first.resultSetId))throw Error('RESULT_SET_EXPIRED')
    if(!first)first=page
    else first.items.push(...page.items)
    if(ids.every(id=>first!.items.some(item=>item.room.id===id)))return first
    cursor=page.nextCursor
    if(cursor&&seen.has(cursor))break
    if(cursor)seen.add(cursor)
  }while(cursor)
  throw Error('RESULT_SET_EXPIRED')
}

type Props={close:()=>void,open:(stay:Stay)=>void}
const key=()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2).padEnd(12,'0')
const cacheKey=(uid:string)=>'stays.v1.'+uid
const message=(e:unknown)=>{
  switch((e as Error)?.message){
    case 'STAY_HAS_BOOKING':return 'Kỳ này có lịch sử đặt phòng nên không thể xóa.'
    case 'VERSION_STALE':case 'CONTEXT_STALE':return 'Dữ liệu đã thay đổi. Hãy tải lại trước khi sửa.'
    case 'RESULT_SET_EXPIRED':return 'Kết quả đã hết hạn. Hãy tìm lại phòng.'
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
      setChoices(rows.filter(row=>row.criteria.locationId===ctx.criteria.locationId&&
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
          <Action selected={!target} disabled={busy} title="Tạo bản lưu mới" onPress={()=>{pick(undefined);setLabel('Kỳ nghỉ của tôi')}}/>
          {choices.map(row=><Action key={row.id} disabled={busy} title={row.label} selected={target?.id===row.id}
            onPress={()=>{pick(row);setLabel(row.label)}}/>)}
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
function formOf(x:Criteria){
  return {locationId:x.locationId,checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),
    budgetTotalVnd:String(x.budgetTotalVnd??''),filters:{mandatory:x.mandatory,preferences:x.preferences,sort:x.sort}}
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
  async function mutate(action:'edit'|'delete'|'chat'|'search'){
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
        if(session.context?.scope.stayId===current.id){
          session.context=undefined
          store.dispatch(search.actions.sync({context:null,status:'idle'}))
          store.dispatch(browse.actions.clear())
        }
        setRows(next);show(undefined);setMode('view');await cache(next);route?.()
        return
      }
      const criteria=action!=='edit'?current.criteria:draft&&validateDraft(draft).criteria
      if(!criteria?.checkIn||!criteria.checkOut){warn('Kiểm tra ngày nhận, trả phòng và ngân sách.');return}
      if(action==='edit')await write(draftKey(current.id),JSON.stringify({draft,revision:expectedRevision}))
      if(!valid())return
      const active=session.context
      if(action!=='edit'&&active?.scope.stayId===current.id){
        syncForm(active.criteria)
        if(action==='chat')chat()
        else{store.dispatch(browse.actions.clear());home()}
        return
      }
      if(action==='edit'&&active?.scope.stayId===current.id&&active!==editContext.current){
        compare(active.criteria);editContext.current=active
        warn('Tiêu chí đã thay đổi trong khi bạn sửa.');top?.();return
      }
      await session.sync(criteria,current.id)
      editContext.current=session.context
      if(!valid())return
      syncForm(criteria)
      if(action==='chat'){chat();return}
      if(action==='search'){store.dispatch(browse.actions.clear());home();return}
      const ctx=session.context!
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
    {!current&&<Text accessibilityRole="header" style={s.title}>Kỳ lưu trú</Text>}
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
        <View style={s.panel}><Text style={s.label}>Phương án đã lưu</Text>
          {current.candidateRoomIds.map((id,i)=><SavedRoomItem key={id} id={id} room={names[id]??'Phương án '+(i+1)}/>)}
          {current.candidatesNeedRefresh?<Recheck/>:<Text style={s.note}>Lưu không giữ giá hoặc chỗ</Text>}
        </View>
        {offline?<Action outline title="Kết nối lại" onPress={()=>retry?.()}/>:<Text style={s.note}>Đã đồng bộ · {new Date(current.updatedAt).toLocaleString('vi-VN')}</Text>}
        <Text style={s.note}>{current.watchId?'Đã có theo dõi':'Chưa theo dõi'} · Chưa hỗ trợ dự báo thời tiết</Text>
        <Action solid title="Sửa kỳ lưu trú" disabled={busy} onPress={()=>route?route(current.id,true):void startEdit(current)}/>
        <Action outline title="Tìm lại theo kỳ này" disabled={busy||!!offline} onPress={()=>void mutate('search')}/>
        <Action outline title="Tiếp tục với trợ lý" disabled={busy||!!offline} onPress={()=>void mutate('chat')}/>
        {current.linkedBookingId?<><Text>Kỳ đã liên kết đặt phòng nên không thể xóa.</Text><Action outline title="Xem đặt phòng" onPress={()=>transaction?.('booking',current.linkedBookingId!)}/></>:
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
      <Action title="Tải lại" disabled={busy} onPress={()=>offline&&retry?retry():void load()}/>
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
      await session.sync(result.criteria,ctx.scope.stayId)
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
