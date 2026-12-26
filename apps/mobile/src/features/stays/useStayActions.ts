import {useEffect,useState} from 'react'
import {session} from '../../core/session/native'
import {Journal} from '../../data/booking-journal'
import {issueQuote} from '../../data/issue-quote'
import {selectedPage} from '../../data/selected-page'
import {browse,comparison,search} from '../../data/slices'
import {invalidate} from '../../data/stays.api'
import {changeScope,scopeDraft,store} from '../../data/store'
import type {Booking} from '../../domain/booking'
import {type Room,signature} from '../../domain/catalog'
import {formOf,validateDraft} from '../../domain/criteria'
import type {Stay} from '../../domain/stay'
import {message,queryDetail} from './stay-queries'
import type {StaysModel} from './useStays'

export type StayActions=ReturnType<typeof useStayActions>
/** What a guest can do with one stay: open a room, ask for a quote, search again, drop an option. */
export function useStayActions(model:StaysModel){
  const {busy,cache,chat,current,deleting,home,load,offline,rows,scope,setRows,show,top,transaction,valid,wait,warn}=model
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
  return {active,askRemove,decide,decision,enter,independent,linked,pendingLink,remove,removeRoom,unavailable}
}
