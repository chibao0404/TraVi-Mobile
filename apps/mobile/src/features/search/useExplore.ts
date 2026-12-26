import React,{useEffect,useRef,useState} from 'react'
import {BackHandler,Platform,ScrollView} from 'react-native'
import {useSelector} from 'react-redux'
import {t,vnd} from '../../core/i18n/vi'
import {rememberPlaces} from '../../core/places'
import {session} from '../../core/session/native'
import {browse,comparison,search} from '../../data/slices'
import {type State,store} from '../../data/store'
import {accept,type Browse,canCompare,type Filter,filters,type HomeItem,type Hotel,hotelSchema,resultSchema,type Room,type RoomPick,roomSchema,signature,toggle,validResult,type Result} from '../../domain/catalog'
import {validateDraft} from '../../domain/criteria'
import type {Editor,Form,Request,SheetControl} from '../../shared/search-form/search-form'
import {dates} from '../../shared/ui/labels'
import {useHotelRooms} from './useHotelRooms'
import {g} from '../../shared/ui/tokens'

type Target=Pick<HomeItem,'room'|'hotelName'|'location'>&{stayFrom?:string,stayTo?:string}
export const change=(data:Partial<Browse>)=>store.dispatch(browse.actions.change(data))
export type ExploreProps={top?:number,restored?:()=>void,gate:(a:'save'|'quote',selected?:string[],rooms?:RoomPick[])=>void,busy:boolean,children:React.ReactNode,scroll:React.MutableRefObject<number>,
  list:React.RefObject<ScrollView|null>,showForm:boolean,feedback:React.ReactNode,separate:(form:Form,update?:boolean)=>void,stay:()=>void,invalid:(field:string)=>void,recover:(error:unknown)=>void}
export type ExploreModel=ReturnType<typeof useExplore>
/** Search state for every search page: the draft, one checked result set, and the room or hotel being read. */
export function useExplore({top=0,restored,gate,busy,children,scroll,list,showForm,feedback,separate,stay,invalid,recover}:ExploreProps){
  const {page,result,roomId,key,dirty,origin,contextId,refreshResults,saleSlot}=useSelector((x:State)=>x.browse)
  const {localDraft:form,syncStatus}=useSelector((x:State)=>x.search)
  const ids=useSelector((x:State)=>x.comparison.ids)
  const host=useRef<SheetControl>(null),pending=useRef<Request>(undefined),target=useRef<Target>(undefined)
  const owner=useRef<{value:Form,close:()=>void,apply:(v:Form)=>void}>({value:form,close(){},apply(){}})
  function open(kind?:Editor,offer?:Request['offer']){
    pending.current=kind&&{kind,offer}
    host.current?.show(pending.current)
  }
  const [decision,decide]=useState<Form>()
  const originStay=session.origin
  const [status,setStatus]=useState<'idle'|'loading'|'error'|'stale'|'unavailable'>('idle')
  const [limited,setLimitRoom]=useState('')
  const [notice,note]=useState(''),[detail,setDetail]=useState<Room>(),[hotel,setHotel]=useState<Hotel>()
  const [cachedAt,rememberTime]=useState('')
  const [reload,retry]=useState(0),[now,clock]=useState(Date.now)
  const [paging,setPaging]=useState<'idle'|'loading'|'error'>('idle')
  const seq=useRef(0),detailSeq=useRef(0)
  // Where the home page was when a suggestion was opened, so back returns to the same card.
  // Opens where the shell left the start page, so the first frame does not undo its restored position.
  const homeTop=useRef(top),saleTop=useRef(0)
  const {criteria,errors}=validateDraft(form)
  const stale=dirty||status==='stale'||syncStatus==='stale'||!!result&&(!criteria||signature(criteria)!==key||
    Date.parse(result.expiresAt)<=now||contextId!==session.context?.id||result.contextRevision!==session.context?.revision)
  const cards=result?.items??[],selected=cards.filter(x=>ids.includes(x.room.id))
  const active=cards.find(x=>x.room.id===roomId)
  const choose=(items:string[])=>store.dispatch(comparison.actions.choose({ids:items,resultSetId:result?.resultSetId,fingerprint:key??''}))
  const filter:Filter=form.filters??filters
  const nights=form.checkIn&&form.checkOut?(Date.parse(form.checkOut)-Date.parse(form.checkIn))/86400000:0
  const period=dates(form.checkIn,form.checkOut)
  const party=(form.guests||'—')+' khách · '+(filter.rooms?filter.rooms+' phòng · ':'')+(form.budgetTotalVnd&&!errors.budgetTotalVnd?vnd(+form.budgetTotalVnd):'Chưa giới hạn')
  const can=canCompare(ids,cards.map(x=>x.room.id),stale)
  const ready=!stale&&status==='idle'&&!!result&&(page==='results'||page==='room'&&detail?.id===roomId)
  useEffect(()=>{change({ready})},[ready,page])
  function go(next:Browse['page'],id?:string){
    note('')
    if(page==='results'){seq.current++;setPaging('idle')}
    if(page==='results')change({scroll:scroll.current})
    change({ready:false,page:next,...(id?{roomId:id,origin:page==='compare'?'compare':'results'}:{})})
  }
  function back(){
    if(page==='room'&&originStay?.roomId===roomId){stay();return}
    seq.current++
    setStatus('idle')
    go(page==='hotel'?'room':page==='room'?origin:page==='compare'?'results':'start')
  }
  useEffect(()=>{
    const h=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(page==='start'){if(originStay){stay();return true}return false}
      back();return true
    })
    const y=page==='results'?store.getState().browse.scroll:page==='start'?homeTop.current:page==='sale'?saleTop.current:0
    if(page==='start')homeTop.current=0
    const frame=requestAnimationFrame(()=>list.current?.scrollTo({y,animated:false}))
    return ()=>{h.remove();cancelAnimationFrame(frame)}
  },[page,origin,originStay])
  useEffect(()=>()=>{seq.current++},[])
  useEffect(()=>{
    if(!result)return
    const timer=setTimeout(()=>clock(Date.now()),Math.max(0,Date.parse(result.expiresAt)-Date.now()+20))
    return ()=>clearTimeout(timer)
  },[result])
  useEffect(()=>{
    if(page!=='room'&&page!=='hotel'||!active||stale)return
    const token=++detailSeq.current,controller=new AbortController()
    const isRoom=page==='room',id=isRoom?active.room.id:active.room.hotelId
    setStatus('loading')
    if(isRoom){
      setDetail(undefined)
      // The room page also shows where the hotel is. Losing it must not block the room.
      void session.port.send('hotels/'+active.room.hotelId,'GET',undefined,{},controller.signal).then(async r=>{
        const data=r.ok?hotelSchema.safeParse((await r.json()).data):undefined
        if(token===detailSeq.current&&data?.success)setHotel(data.data)
      }).catch(()=>{})
    }
    void session.port.send((isRoom?'rooms/':'hotels/')+id,'GET',undefined,{},controller.signal).then(async response=>{
      if(isRoom&&response.status===404){if(token===detailSeq.current)setStatus('unavailable');return}
      if(!response.ok)throw Error()
      const {data}=await response.json()
      if(token!==detailSeq.current)return
      if(data.id!==id)throw Error()
      if(isRoom){
        const r=roomSchema.parse(data)
        if(!r.active||r.version!==active.room.version||r.hotelId!==active.room.hotelId){setStatus('stale');change({dirty:true});return}
        setDetail(r)
      }else {setHotel(hotelSchema.parse(data));rememberTime(new Date().toLocaleTimeString('vi-VN'))}
      setStatus('idle')
    }).catch(()=>{if(token===detailSeq.current)setStatus('error')})
    return ()=>{detailSeq.current++;controller.abort()}
  },[page,roomId,reload,result,stale])
  useEffect(()=>{
    if(status!=='idle'||!(page==='room'?detail:page==='hotel'?hotel:null))return
    const frame=requestAnimationFrame(()=>restored?.())
    return ()=>cancelAnimationFrame(frame)
  },[status,page,detail,hotel])
  const hotelRooms=useHotelRooms(!stale&&(page==='room'||page==='hotel')?session.context?.id:undefined,active?.room.hotelId,
    page==='room'?roomId:undefined,result?.resultSetId+':'+reload+':'+page)
  async function find(value:Form,restore=false,append=false,wanted?:Target){
    const prior=append?result:undefined
    if(append&&(!prior?.nextCursor||paging==='loading'||stale))return
    const {criteria:q,errors:issues}=validateDraft(value)
    if(!q||!q.checkIn||!q.checkOut||!q.guests){
      // A missing fact opens its own editor. The typed form is only for values the server would refuse.
      if(q&&host.current){
        open(!q.checkIn||!q.checkOut?'dates':'people')
        note(!q.checkIn||!q.checkOut?'Chọn đủ ngày nhận và trả phòng.':'Hãy nhập số khách.')
        return
      }
      invalid(['checkIn','checkOut','guests','budgetTotalVnd'].find(k=>k in issues||(k!=='budgetTotalVnd'&&!value[k as keyof Form]))??'checkIn')
      // On the home page the typed form shows its own messages next to each field.
      if(!q&&page!=='start')note(t(Object.values(issues)[0]!))
      return
    }
    if(originStay&&!originStay.update&&signature(q)!==signature(originStay.criteria)){decide(value);return}
    const request=++seq.current,stamp=signature(q)
    note('')
    setPaging(append?'loading':'idle')
    if(!append)setStatus('loading')
    if(!restore&&!append)change({page:'results',scroll:0,ready:false})
    try{
      if(!append)await session.sync(q,originStay&&!originStay.update?originStay.id:null)
      if(request!==seq.current||session.origin!==originStay)return
      const ctx=session.context
      if(!ctx||signature(ctx.criteria)!==stamp)throw Error('CONTEXT_STALE')
      store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
      const uid=session.port.uid(),generation=session.generation
      if(prior&&(ctx.id!==contextId||ctx.revision!==prior.contextRevision||stamp!==key||
        Date.parse(prior.expiresAt)<=Date.now()))throw Error('CONTEXT_STALE')
      const raw=await session.request<unknown>('contexts/'+ctx.id+'/search','POST',{expectedRevision:ctx.revision,limit:20,cursor:prior?.nextCursor??null})
      if(request!==seq.current)return
      if(uid!==session.port.uid()||generation!==session.generation)throw Error('obsolete')
      if(session.context!==ctx)throw Error('obsolete')
      const data=resultSchema.parse(raw)
      const current=validateDraft(store.getState().search.localDraft).criteria
      if(!current||signature(current)!==stamp||session.context?.id!==ctx.id||!accept(request,seq.current,data.contextRevision,session.context.revision)||
        !validResult(raw,q)||Date.parse(data.expiresAt)<=Date.now())throw Error('CONTEXT_STALE')
      if(prior){
        if(store.getState().browse.page!=='results')return
        if(store.getState().browse.result!==prior||data.resultSetId!==prior.resultSetId||
          data.expiresAt!==prior.expiresAt||data.nextCursor===prior.nextCursor)throw Error('RESULT_SET_EXPIRED')
        const items=new Map(prior.items.map(item=>[item.room.id,item]))
        for(const item of data.items)if(!items.has(item.room.id))items.set(item.room.id,item)
        change({result:{...data,combos:prior.combos,items:Array.from(items.values())}})
        setPaging('idle')
        return
      }
      const allowed=data.items.map(x=>x.room.id)
      const keep=key===stamp?ids.filter(id=>allowed.includes(id)):[]
      store.dispatch(comparison.actions.choose({ids:keep,fingerprint:stamp,resultSetId:data.resultSetId}))
      change({result:data,contextId:ctx.id,key:stamp,dirty:false,
        ...(restore&&roomId&&!allowed.includes(roomId)?{page:'results'}:{})})
      if(wanted){
        const match=data.items.find(x=>x.room.id===wanted.room.id)??data.items.find(x=>x.room.hotelId===wanted.room.hotelId)
        if(match)change({page:'room',roomId:match.room.id,origin:page==='sale'?'sale':'start',ready:false})
        if(match&&wanted.stayFrom&&!match.price.flashSale)
          note('Flash Sale không áp dụng cho kỳ này hoặc đã hết suất. Giá dưới đây là giá thường.')
        if(!match)note(wanted.hotelName+' không có phòng phù hợp với ngày và điều kiện này. Dưới đây là các phòng khác ở '+wanted.location.label+'.')
      }
      clock(Date.now());setStatus('idle')
    }catch(e){
      if(request!==seq.current)return
      const code=e instanceof Error?e.message:''
      setPaging('idle')
      if(code==='expired'||code==='NOT_FOUND'||code==='FORBIDDEN'||code==='obsolete'){
        setStatus('idle')
        if(code==='obsolete')return
        change({page:'start',dirty:true,ready:false})
        recover(e)
        return
      }
      if(code==='CONTEXT_STALE'||code==='RESULT_SET_EXPIRED'){
        if(session.context&&session.context.revision!==result?.contextRevision)
          store.dispatch(search.actions.sync({context:session.context,status:'stale'}))
        change({dirty:true});setStatus('stale')
      }else if(append)setPaging('error')
      else setStatus('error')
    }
  }
  useEffect(()=>{
    if(!refreshResults||busy||page!=='results')return
    change({refreshResults:false})
    if(syncStatus!=='stale')void find(form)
  },[refreshResults,busy,page])
  useEffect(()=>{
    if(result&&page!=='start'&&page!=='sale'&&session.context&&contextId!==session.context.id&&!dirty)void find(form,true)
  },[])
  // A suggestion only fills the destination. Price and stock still come from a normal search.
  function openSuggestion(item:Target){
    if(busy||syncStatus==='stale')return
    if(page==='sale')saleTop.current=scroll.current
    else homeTop.current=scroll.current
    const {near:_,...rest}=form,value={...rest,locationId:item.location.id,label:item.location.label}
    rememberPlaces([item.location])
    update(value)
    // A sale always opens its price calendar, because only some nights are reduced.
    if(value.checkIn&&value.checkOut&&!item.stayFrom)void find(value,false,false,item)
    else{
      target.current=item
      open('dates',item.stayFrom&&item.stayTo?{from:item.stayFrom,to:item.stayTo,room:item.room.id,name:item.hotelName}:undefined)
    }
  }
  function openSale(start:string){
    homeTop.current=scroll.current;saleTop.current=0
    change({page:'sale',saleSlot:start,ready:false})
  }
  const suggest=useRef(openSuggestion)
  suggest.current=openSuggestion
  const [onSuggestion]=useState(()=>(item:Target)=>suggest.current(item))
  function update(value:Form){
    const wanted=target.current
    open(undefined);note('');target.current=undefined
    if(wanted&&value.checkIn&&value.checkOut){
      store.dispatch(search.actions.edit(value))
      void find(value,false,false,wanted)
      return
    }
    if(JSON.stringify(value)===JSON.stringify(form))return
    const changed=validateDraft(value).criteria
    if(page==='results'&&originStay&&!originStay.update&&changed&&signature(changed)!==signature(originStay.criteria)){
      decide(value);return
    }
    if(form.locationId!==value.locationId&&value.locationId!==criteria?.locationId)choose([])
    store.dispatch(search.actions.edit(value))
    if(result)change({dirty:true})
    if(page==='results'){
      if(!value.checkIn||!value.checkOut)go('start')
      else void find(value)
    }
  }
  function select(id:string){
    setLimitRoom('')
    if(ids.length===3&&!ids.includes(id)){setLimitRoom(id);return}
    note('');choose(toggle(ids,id))
  }
  const limitRoom=ids.length===3?limited:''
  owner.current={value:form,close:()=>{open(undefined);target.current=undefined},apply:update}
  const inset=Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android
  return {active,back,busy,cachedAt,can,cards,children,contextId,criteria,decide,decision,detail,
    feedback,filter,find,form,gate,go,host,hotel,hotelRooms,ids,inset,limitRoom,nights,notice,onSuggestion,open,openSale,saleSlot,
    originStay,owner,page,paging,party,pending,period,refreshResults,reload,result,retry,select,selected,separate,
    showForm,stale,status,stay,syncStatus,update}
}
