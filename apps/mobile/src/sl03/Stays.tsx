import React,{useEffect,useRef,useState} from 'react'
import {BackHandler,Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {session} from '../sl01/native'
import {validateDraft,type Criteria} from '../sl01/session'
import {store,browse,search} from '../sl01/state'
import {vnd} from '../sl01/vi'
import {Action,c,dates,s,labels} from '../sl02/ui'
import {resultSchema} from '../sl02/model'

export type Stay={watchId:string|null,id:string,label:string,criteria:Criteria,revision:number,candidatesNeedRefresh:boolean,
  candidateRoomIds:string[],linkedBookingId:string|null,updatedAt:string}
type Page={items:Stay[],nextCursor:string|null}
type Props={close:()=>void,open:(stay:Stay)=>void}
const key=()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2).padEnd(12,'0')
const cacheKey=(uid:string)=>'stays.v1.'+uid
const message=(e:unknown)=>{
  switch((e as Error)?.message){
    case 'STAY_HAS_BOOKING':return 'Kỳ này có lịch sử đặt phòng nên không thể xóa.'
    case 'VERSION_STALE':case 'CONTEXT_STALE':return 'Dữ liệu đã thay đổi. Hãy tải lại trước khi sửa.'
    case 'RESULT_SET_EXPIRED':return 'Kết quả đã hết hạn. Hãy tìm lại phòng.'
    case 'NOT_FOUND':return 'Kỳ lưu trú không còn khả dụng.'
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
  const ctx=useRef(session.context).current,token=useRef(key()),uid=useRef(session.port.uid()).current
  useEffect(()=>{
    if(!ctx)return
    let live=true
    void session.request<Page>('stays?limit=50').then(page=>{
      if(live)setChoices(page.items.filter(row=>row.criteria.locationId===ctx.criteria.locationId&&
        row.criteria.checkIn===ctx.criteria.checkIn&&row.criteria.checkOut===ctx.criteria.checkOut))
    }).catch(()=>{})
    const view=store.getState().browse
    if(view.contextId===ctx.id&&view.result?.contextRevision===ctx.revision&&!view.dirty&&
      Date.parse(view.result.expiresAt)>Date.now()&&ids.every(id=>view.result!.items.some(i=>i.room.id===id))){
      setResult(view.result)
      return ()=>{live=false}
    }
    void session.request('contexts/'+ctx.id+'/search','POST',{expectedRevision:ctx.revision,cursor:null,limit:20})
      .then(raw=>{
        const r=resultSchema.parse(raw)
        if(r.contextRevision!==ctx.revision||!ids.every(id=>r.items.some(i=>i.room.id===id)))throw Error('RESULT_SET_EXPIRED')
        if(live)setResult(r)
      }).catch(e=>{if(live)warn(message(e))})
    return ()=>{live=false}
  },[])
  async function save(){
    if(!ctx||!result||busy)return
    if(session.context!==ctx||session.port.uid()!==uid||Date.parse(result.expiresAt)<=Date.now()){
      warn(message(Error('RESULT_SET_EXPIRED')));return
    }
    wait(true)
    try{
      const row=await session.request<Stay>(target?'stays/'+target.id:'stays',target?'PATCH':'POST',{
        ...(target?{expectedRevision:target.revision}:{}),contextId:ctx.id,contextRevision:ctx.revision,
        resultSetId:result.resultSetId,candidateRoomIds:ids,label:label.trim()},target?undefined:token.current)
      if(!row.id||!row.revision||session.port.uid()!==uid)throw Error()
      open(row)
    }catch(e){warn(message(e));wait(false)}
  }
  return <Modal visible animationType="slide" onRequestClose={()=>{if(!busy)close()}}>
    <SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:16}}>
        <Text accessibilityRole="header" style={s.title}>Lưu phương án</Text>
        {ctx&&<Summary criteria={ctx.criteria}/>}
        <View style={s.panel}>
          <Text style={s.label}>{ids.length} phương án · Chưa giữ phòng</Text>
          {result?ids.map(id=>{
            const item=result.items.find(i=>i.room.id===id)!
            return <Text key={id} style={s.name}>{item.hotelName} · {item.room.name}</Text>
          }):!error&&<Text>Đang kiểm tra phòng…</Text>}
        </View>
        {choices.length>0&&<View style={s.panel}>
          <Text style={s.label}>Lưu vào kỳ nào?</Text>
          <Action selected={!target} disabled={busy} title="Tạo bản lưu mới" onPress={()=>{pick(undefined);setLabel('Kỳ nghỉ của tôi')}}/>
          {choices.map(row=><Action key={row.id} disabled={busy} title={row.label} selected={target?.id===row.id}
            onPress={()=>{pick(row);setLabel(row.label)}}/>)}
          {!!target&&<Text style={s.note}>Thay thế nhu cầu và các phương án của kỳ đã chọn. Đặt phòng liên kết không thay đổi.</Text>}
        </View>}
        <Field title="Tên kỳ lưu trú" value={label} change={v=>{if(!busy){setLabel(v);token.current=key()}}}/>
        {!!error&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
        <Action solid title={busy?'Đang lưu…':'Xác nhận lưu'} disabled={busy||!label.trim()||!result} onPress={()=>void save()}/>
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
export function Stays({initial,home,chat,top}:{top?:()=>void,initial?:Stay,home:()=>void,chat:()=>void}){
  const uid=session.port.uid()!,owner=session.user?.id??session.privateCache.get('offlineOwner.'+uid)
  const generation=session.generation
  const [booked,segment]=useState(false)
  const [rows,setRows]=useState<Stay[]>(initial?[initial]:[]),[current,show]=useState(initial)
  const [mode,setMode]=useState<'view'|'edit'|'delete'>('view'),[error,warn]=useState('')
  const [offline,stamp]=useState(''),[busy,wait]=useState(true),[names,setNames]=useState<Record<string,string>>({})
  const [draft,edit]=useState(initial?formOf(initial.criteria):undefined)
  const token=useRef(key()),alive=useRef(true)
  const valid=()=>alive.current&&session.port.uid()===uid&&session.generation===generation&&(session.user?.id??session.privateCache.get('offlineOwner.'+uid))===owner
  async function cache(items:Stay[]){
    if(valid())await session.port.save(cacheKey(uid),JSON.stringify({owner,items,time:Date.now()})).catch(()=>{})
  }
  async function load(){
    wait(true);warn('')
    try{
      if(!session.user)throw Error('network')
      const items:Stay[]=[]
      let cursor:string|null=null
      do{
        const page:Page=await session.request('stays?limit=50'+(cursor?'&cursor='+cursor:''))
        if(!valid())return
        items.push(...page.items)
        cursor=page.nextCursor
      }while(cursor)
      setRows(items);stamp('');await cache(items)
    }catch(e){
      if((e as Error)?.message==='expired'||(e as Error)?.message==='obsolete'){setRows([]);show(undefined);stamp('phiên đã hết hạn');return}
      const raw=await session.port.load(cacheKey(uid)).catch(()=>null)
      if(!valid())return
      try{
        const saved=JSON.parse(raw??'null')
        if(!saved||saved.owner!==owner)throw Error()
        setRows(saved.items);stamp(new Date(saved.time).toLocaleString('vi-VN'))
      }catch{warn(message(e));stamp('chưa có bản lưu')}
    }finally{if(valid())wait(false)}
  }
  useEffect(()=>{alive.current=true;session.privateCache.delete('openedStay');void load();return ()=>{alive.current=false}},[])
  useEffect(()=>{
    if(!current||offline)return
    let live=true
    for(const id of current.candidateRoomIds)void session.request<{name:string}>('rooms/'+id)
      .then(room=>{if(live&&valid())setNames(old=>({...old,[id]:room.name}))}).catch(()=>{})
    return ()=>{live=false}
  },[current,offline])
  useEffect(()=>{top?.()},[current?.id,mode])
  function back(){
    if(busy)return true
    warn('')
    if(mode!=='view')setMode('view')
    else if(current)show(undefined)
    else return false
    return true
  }
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',back);return ()=>sub.remove()})
  async function detail(item:Stay){
    wait(true);warn('')
    try{
      const fresh=offline?item:await session.request<Stay>('stays/'+item.id)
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
        await session.port.save('draft.'+uid+'.'+current.id,null).catch(()=>{})
        if(session.context?.scope.stayId===current.id){
          session.context=undefined
          store.dispatch(search.actions.sync({context:null,status:'idle'}))
          store.dispatch(browse.actions.clear())
        }
        setRows(next);show(undefined);setMode('view');await cache(next)
        return
      }
      const criteria=action!=='edit'?current.criteria:draft&&validateDraft(draft).criteria
      if(!criteria?.checkIn||!criteria.checkOut){warn('Kiểm tra ngày nhận, trả phòng và ngân sách.');return}
      await session.sync(criteria,current.id)
      if(!valid())return
      syncForm(criteria)
      if(action==='chat'){chat();return}
      if(action==='search'){store.dispatch(browse.actions.clear());home();return}
      const ctx=session.context!
      const updated=await session.request<Stay>(path,'PATCH',{expectedRevision,contextId:ctx.id,contextRevision:ctx.revision,
        candidateRoomIds:current.candidateRoomIds,resultSetId:null,label:current.label})
      if(!valid()||updated.id!==current.id)throw Error('obsolete')
      const next=[updated,...rows.filter(r=>r.id!==updated.id)]
      await session.port.save('draft.'+uid+'.'+current.id,null).catch(()=>{})
      setRows(next);warn('');show(updated);setMode('view');await cache(next)
    }catch(e){warn(message(e))}finally{wait(false)}
  }
  return <View style={{gap:14}}>
    {!current&&session.user&&<Text accessibilityRole="header" style={s.title}>Kỳ lưu trú</Text>}
    {!!offline&&<Text style={s.note}>Ngoại tuyến · {offline}. Chỉ sửa nháp trên thiết bị.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
    {busy&&<Text accessibilityLiveRegion="polite">Đang cập nhật…</Text>}
    {current?<View style={{gap:14}}>
      <Action title={mode==='view'?'Danh sách kỳ lưu trú':'Quay lại'} icon="arrow-left" disabled={busy} onPress={back}/>
      <Text accessibilityRole="header" style={s.title}>{mode==='edit'?'Sửa kỳ lưu trú':mode==='delete'?'Xóa kỳ đã lưu?':current.label}</Text>
      {mode==='edit'&&draft?<>
        <Field title="Nhận phòng (YYYY-MM-DD)" value={draft.checkIn} change={checkIn=>edit({...draft,checkIn})}/>
        <Field title="Trả phòng (YYYY-MM-DD)" value={draft.checkOut} change={checkOut=>edit({...draft,checkOut})}/>
        <Field numeric title="Ngân sách toàn kỳ (₫)" value={draft.budgetTotalVnd} change={budgetTotalVnd=>edit({...draft,budgetTotalVnd})}/>
        <Text style={s.note}>{draft.guests} khách · {labels(draft.filters.mandatory)||'Không có điều kiện bắt buộc'}. Tìm lại để đổi khách hoặc bộ lọc.</Text>
        {current.linkedBookingId&&<Text>Đặt phòng liên kết không thay đổi.</Text>}
        <Text style={s.note}>Đổi ngày hoặc ngân sách cần kiểm tra lại phòng.</Text>
        <Action solid title={offline?'Giữ bản nháp':'Lưu thay đổi'} disabled={busy} onPress={()=>offline?
          void session.port.save('draft.'+uid+'.'+current.id,JSON.stringify({draft,revision:current.revision})).then(()=>setMode('view')).catch(()=>warn('Không thể lưu nháp.')):void mutate('edit')}/>
      </>:mode==='delete'?<>
        <Text style={s.label}>{current.label}</Text><Summary criteria={current.criteria}/>
        <Text>Thao tác này sẽ dừng theo dõi kỳ lưu trú và không thể hoàn tác.</Text>
        <Pressable accessibilityRole="button" disabled={busy||!!offline} style={[s.action,{backgroundColor:c.danger}]} onPress={()=>void mutate('delete')}>
          <Text style={{color:c.canvas,fontWeight:'700'}}>Xác nhận xóa</Text></Pressable>
        <Action outline title="Hủy" disabled={busy} onPress={back}/>
      </>:<>
        <Summary criteria={current.criteria}/>
        <View style={s.panel}><Text style={s.label}>Phương án đã lưu</Text>
          {current.candidateRoomIds.map((id,i)=><Text style={s.name} key={id}>{names[id]??'Phương án '+(i+1)}</Text>)}
          <Text style={current.candidatesNeedRefresh?s.bad:s.note}>{current.candidatesNeedRefresh?'Cần kiểm tra lại phòng và giá':'Lưu không giữ giá hoặc chỗ'}</Text>
        </View>
        <Text style={s.note}>{offline?'Bản lưu trên máy':'Đã đồng bộ'} · {new Date(current.updatedAt).toLocaleString('vi-VN')}</Text>
        <Text style={s.note}>{current.watchId?'Đã có theo dõi':'Chưa theo dõi'} · Chưa hỗ trợ dự báo thời tiết</Text>
        <Action solid title="Sửa kỳ lưu trú" disabled={busy} onPress={async()=>{
          const raw=await session.port.load('draft.'+uid+'.'+current.id).catch(()=>null)
          let local
          try{local=JSON.parse(raw??'null')}catch{}
          if(!valid())return
          const useDraft=local?.revision===current.revision
          edit(useDraft?local.draft:formOf(current.criteria));setMode('edit')
          warn(useDraft?'Bản nháp trên thiết bị, chưa đồng bộ.':'')
        }}/>
        <Action outline title="Tìm lại theo kỳ này" disabled={busy||!!offline} onPress={()=>void mutate('search')}/>
        <Action outline title="Tiếp tục với trợ lý" disabled={busy||!!offline} onPress={()=>void mutate('chat')}/>
        {current.linkedBookingId?<Text>Kỳ đã liên kết đặt phòng nên không thể xóa.</Text>:
          <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||!!offline}} style={s.action}
            disabled={busy||!!offline} onPress={()=>setMode('delete')}><Text style={[s.bad,{opacity:offline||busy?0.44:1}]}>Xóa kỳ lưu trú</Text></Pressable>}
      </>}
    </View>:<>
      <View style={[s.row,{gap:8}]}>{['Đã lưu','Đã đặt'].map((name,i)=>
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected:booked===!!i}}
          style={[s.action,{flex:1,backgroundColor:booked===!!i?c.brandTint:c.canvas}]}
          onPress={()=>segment(!!i)}><Text style={[s.label,{color:booked===!!i?c.brand:c.textSecondary}]}>{name}</Text></Pressable>)}</View>
      {booked?<Text style={s.note}>Danh sách đặt phòng chưa được hỗ trợ trong bản này.</Text>:<>
      {!busy&&!rows.length&&!offline&&<><Text style={s.name}>Chưa có kỳ lưu trú đã lưu</Text><Action solid title="Tìm phòng" onPress={home}/></>}
      {rows.map(row=><View key={row.id} style={s.panel}><Text style={s.label}>{row.label}</Text>
        <Summary criteria={row.criteria}/>
        <Text style={s.note}>{row.candidateRoomIds.length} phương án · {row.watchId?'Có theo dõi':'Chưa theo dõi'}</Text>
        {row.candidatesNeedRefresh&&<Text style={s.bad}>Cần kiểm tra lại phòng và giá</Text>}
        <Action outline title="Xem chi tiết" disabled={busy} onPress={()=>void detail(row)}/></View>)}
      </>}
      <Action title="Tải lại" disabled={busy} onPress={()=>void load()}/>
    </>}
  </View>
}
export function ChatContext({home}:{home:()=>void}){
  const [ctx,setCtx]=useState(session.context)
  const [budget,setBudget]=useState(String(ctx?.criteria.budgetTotalVnd??''))
  const [status,note]=useState(''),[pending,wait]=useState(false)
  async function apply(){
    if(!ctx||pending||ctx!==session.context)return
    const result=validateDraft({...formOf(ctx.criteria),budgetTotalVnd:budget})
    if(!result.criteria){note('Kiểm tra ngân sách và ngày ở.');return}
    wait(true)
    try{
      await session.sync(result.criteria,ctx.scope.stayId)
      syncForm(result.criteria)
      setCtx(session.context)
      note('Đã đồng bộ tiêu chí tìm phòng. Kỳ đã lưu chỉ đổi khi bạn xác nhận lưu.')
    }catch{
      setCtx(session.context)
      note('Chưa đồng bộ. Kiểm tra tiêu chí mới nhất trước khi thử lại.')
    }finally{wait(false)}
  }
  return <View style={s.panel}>
    {ctx&&<>
      <Summary criteria={ctx.criteria}/>
      <Field numeric title="Ngân sách toàn kỳ (₫)" value={budget} change={setBudget}/>
      <Action solid title={pending?'Đang đồng bộ…':'Áp dụng cho tìm phòng'} disabled={pending} onPress={()=>void apply()}/>
      {!!status&&<Text accessibilityLiveRegion="polite" style={s.note}>{status}</Text>}
    </>}
    <Text style={s.note}>Trợ lý chưa hỗ trợ trò chuyện trực tiếp.</Text>
    <Action outline title="Sửa tiêu chí tìm phòng" onPress={()=>{store.dispatch(browse.actions.clear());home()}}/>
  </View>
}
