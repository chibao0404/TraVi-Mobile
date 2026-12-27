import {useEffect,useRef,useState} from 'react'
import {BackHandler,TextInput} from 'react-native'
import {session} from '../../core/session/native'
import {type SavedRoom,transport} from '../../core/session/session'
import type {OpenFlow} from '../../data/bookings.api'
import {browse,search} from '../../data/slices'
import {invalidate} from '../../data/stays.api'
import {changeScope,store} from '../../data/store'
import type {Room} from '../../domain/catalog'
import {type Criteria,formOf,validateDraft} from '../../domain/criteria'
import type {Stay} from '../../domain/stay'
import {catalogImage} from '../../shared/ui/RoomPhoto'
import {turnBack} from '../../shared/ui/turn'
import {cacheKey,key,message,queryDetail,queryList} from './stay-queries'

export type StaysProps={transaction?:OpenFlow,loaded?:()=>void,position?:{booked?:boolean},retry?:()=>void,stayId?:string,editing?:boolean,route?:(id?:string,edit?:boolean)=>void,recover?:()=>void,top?:()=>void,home:()=>void,chat:()=>void}
export type StaysModel=ReturnType<typeof useStays>
/** Loading, cache, drafts and saving of the guest's own stays. */
export function useStays({transaction,loaded,position,stayId,editing,route,recover,retry,home,chat,top}:StaysProps){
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
    turnBack()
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
  return {back,booked,budgetInput,busy,cache,calendar,chat,chooseDate,compare,conflict,current,dateError,deleting,
    detail,draft,draftKey,edit,error,exitScreen,home,initialDraft,issues,leave,leaving,load,mode,mutate,names,offline,
    position,recover,recovery,retry,route,rows,saveEdit,scope,segment,setMode,setRows,show,startEdit,stayId,submitted,
    top,transaction,valid,validate,wait,warn,write}
}
