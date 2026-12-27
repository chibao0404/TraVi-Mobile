import {useRouter} from 'expo-router'
import React,{useEffect,useRef,useState} from 'react'
import {AppState,BackHandler,ScrollView,TextInput} from 'react-native'
import {useSelector} from 'react-redux'
import {session} from '../core/session/native'
import type {Flow,OpenFlow} from '../data/bookings.api'
import {issueQuote} from '../data/issue-quote'
import {keepSearch} from '../data/search-memory'
import {catalog} from '../data/locations.api'
import {browse,comparison,initial,search} from '../data/slices'
import {changeScope,type State,store} from '../data/store'
import {picks,type RoomPick} from '../domain/catalog'
import {validateDraft} from '../domain/criteria'
import type {NoticeTarget} from '../domain/notice'
import {type Intent,resume} from '../domain/pending-action'
import type {Stay} from '../domain/stay'
import {turnBack} from '../shared/ui/turn'
import {memory} from './route-memory'
import {start,verified} from './shell-start'
import {type Tab,usePublishTabs} from './TabBar'

export type Page=Tab|'stays'
const paths={home:'/(tabs)/search',stays:'/(tabs)/stays',trips:'/(tabs)/trips',chat:'/(tabs)/assistant',account:'/account'} as const
type Dialog='gate'|'login'|'new'|'logout'|null
export type ShellProps={previous?:string,flow?:Flow,resource?:string,stayId?:string,editing?:boolean,page?:Page,auth?:'login'|'new'}
export type ShellModel=ReturnType<typeof useShell>
/** Session check, navigation, sign-in and the account gate. Screens inside the shell only receive callbacks. */
export function useShell({page='home',auth,stayId,editing,flow,resource,previous}:ShellProps){
  const router=useRouter()
  if(memory.position.generation!==session.generation)memory.position={generation:session.generation}
  const transaction:OpenFlow=(next,id,prior)=>{
    memory.position.notice=undefined
    if(next==='booking'&&id&&stayId)memory.position.linked={booking:id,stay:stayId}
    else if(next!=='booking'||memory.position.linked?.booking!==id)memory.position.linked=undefined
    if(!memory.position.linked&&next!=='quote')memory.position.booked=true
    if(next==='result')router.replace({pathname:'/booking-result',params:id?{id}:{}})
    else if(id)router.replace({pathname:next==='booking'?'/bookings/[id]':'/quotes/[id]',params:prior?{id,previous:prior}:{id}})
  }
  function returnToSearch(soldOut=false){
    if(soldOut){
      store.dispatch(browse.actions.change({page:'results',origin:'results',scroll:0,ready:false,
        dirty:true,roomId:undefined,result:undefined,contextId:undefined,refreshResults:true}))
    }else store.dispatch(browse.actions.clear())
    go('home')
  }
  const keepPlace=()=>{memory.position.offsets={...memory.position.offsets,[page]:{key:routeKey,y:scroll.current}}}
  /** Opens what a notice is about and remembers the tab it was read on, so Back returns there. */
  function openNotice({bookingId,weather,stay}:NoticeTarget){
    const from=page as Tab,{booked}=memory.position
    if(bookingId){
      keepPlace()
      transaction('booking',bookingId)
      memory.position.notice={page:from,target:bookingId,booked}
    }else if(weather){
      keepPlace()
      const next=new Date(Date.parse(weather.date)+86400000).toISOString().slice(0,10)
      router.push({pathname:'/weather',params:{locationId:weather.locationId,checkIn:weather.date,checkOut:next}})
    }else if(stay){
      // The watched rooms are listed under trips, with the price of the last check.
      if(page!=='trips'){keepPlace();go('trips')}
    }else{
      memory.position.notice={page:from,target:'sale'}
      store.dispatch(browse.actions.change({page:'sale',saleSlot:undefined,ready:false}))
      if(page!=='home'){keepPlace();go('home')}
    }
  }
  const openProfile=()=>router.replace({pathname:'/onboarding',params:{from:'account'}})
  function leaveNotice(target?:string){
    const notice=memory.position.notice
    if(!notice||notice.target!==target)return false
    memory.position.notice=undefined
    if(notice.page===page)return false
    if(target!=='sale')memory.position.booked=notice.booked
    go(notice.page)
    return true
  }
  function leave(){
    turnBack()
    if(flow==='booking'&&leaveNotice(resource))return
    if(flow==='quote'){
      const origin=session.privateCache.get('chat.quoteReturn') as {id:string,context?:typeof session.context}|undefined
      session.privateCache.delete('chat.quoteReturn')
      if(origin&&origin.id===resource&&origin.context===session.context)return go('chat')
      if(session.origin?.roomId&&view.page==='start')return route(session.origin.id)
      return go('home')
    }
    const linked=memory.position.linked
    memory.position.linked=undefined
    if(flow==='booking'&&linked&&linked.booking===resource)return route(linked.stay)
    memory.position.booked=true
    go('stays')
  }
  function go(tab:Page){
    router.replace(paths[tab])
  }
  function switchTab(tab:Tab){
    if(tab===page&&!(tab==='home'&&session.origin))return
    if(tab==='home'&&session.origin){
      changeScope()
      if(tab===page){resetScope(n=>n+1);validate(false);requireSearch(false);notify('');return}
    }
    if(tab==='home'&&view.page!=='start')store.dispatch(browse.actions.change({page:'start'}))
    keepPlace()
    if(page==='home'&&view.page==='results')store.dispatch(browse.actions.change({scroll:scroll.current}))
    if(tab==='account'&&page!=='stays'&&page!=='account')memory.position.from=page
    go(tab)
  }
  /** Remembers which screen opened a stay, so Back returns there. */
  const fromTrips=()=>{if(page==='trips')memory.position.trips=true;else if(page==='account')memory.position.trips=false}
  const route=(id?:string,edit=false)=>(fromTrips(),id)?router.replace({pathname:edit?'/stays/[id]/edit':'/stays/[id]',params:{id}}):go('stays')
  const [review,setReview]=useState<string[]>()
  const [failure,fail]=useState('')
  const [scopeVersion,resetScope]=useState(0)
  function separate(value:typeof initial,update=false){
    const target=session.origin
    changeScope(update&&target?{...target,update:true,roomId:undefined}:undefined,value)
    validate(false);requireSearch(false);notify('');fail('')
    resetScope(n=>n+1)
    if(update)store.dispatch(browse.actions.change({page:'results',refreshResults:true}))
    if(page!=='home')go('home')
    else list.current?.scrollTo({y:0,animated:false})
  }
  const [dialog,setDialog]=useState<Dialog>(auth??null)
  function open(next:Dialog){
    if(next==='login'||next==='new')router.replace(next==='login'?'/auth/login':'/auth/register')
    else setDialog(next)
  }
  const form=useSelector((s:State)=>s.search.localDraft)
  const view=useSelector((s:State)=>s.browse)
  // Combos of the search and of the hotel that is open.
  const groups=[...view.result?.combos??[],...view.combos??[]]
  const routeKey=page==='home'?[view.page,view.roomId,view.result?.resultSetId].join(':'):resource??stayId??page
  const resumePosition=useRef(memory.position.offsets?.[page])
  const savedTop=resumePosition.current?.key===routeKey?resumePosition.current.y:0
  useEffect(()=>{if(memory.position.offsets)delete memory.position.offsets[page]},[])
  function restoreScroll(_:number,height:number){
    const saved=resumePosition.current
    if(!saved||saved.key!==routeKey||height<saved.y||busy)return
    if(page==='home'&&(view.page==='room'||view.page==='hotel')&&!detailReady.current)return
    if(page==='stays'&&!flow&&!stayReady.current)return
    resumePosition.current=undefined
    list.current?.scrollTo({y:saved.y,animated:false})
    // A long page can report its height before the phone has laid it out. Then the first move stops at the old end.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(scroll.current<saved.y-1)list.current?.scrollTo({y:saved.y,animated:false})}))
  }
  useEffect(()=>{
    // The sale page belongs to the search tab. Leaving that tab closes it.
    if(page!=='home'&&view.page==='sale')store.dispatch(browse.actions.change({page:'start'}))
  },[])
  useEffect(()=>{if(page==='home'&&view.page==='start')memory.position.notice=undefined},[view.page])
  const detailReady=useRef(false),stayReady=useRef(false)
  const inner=page==='home'&&view.page!=='start'
  const ids=useSelector((s:State)=>s.comparison.ids)
  const pendingAction=useSelector((s:State)=>s.comparison.pending)
  const set=(v:typeof initial)=>store.dispatch(search.actions.edit(v))
  const select=(v:string[])=>store.dispatch(comparison.actions.choose({ids:v,fingerprint:JSON.stringify(form)}))
  const [warm]=useState(()=>!auth&&!flow&&!stayId&&page!=='stays'&&!pendingAction&&verified())
  const mounted=useRef(true)
  const [busy,wait]=useState(!auth&&!warm),[message,notify]=useState('')
  const tabbed=!auth&&!flow&&!editing&&page!=='stays'&&!inner
  usePublishTabs(tabbed?{active:page as Tab,busy}:undefined,switchTab)
  const syncStatus=useSelector((s:State)=>s.search.syncStatus)
  const [showErrors,validate]=useState(syncStatus==='invalid')
  const [required,requireSearch]=useState(false)
  const errors=showErrors?validateDraft(form).errors:{}
  if(required){
    if(!form.checkIn)errors.checkIn='home.needIn'
    if(!form.checkOut)errors.checkOut='home.needOut'
    if(!form.guests)errors.guests='home.needGuests'
  }
  const inputs=useRef<Record<string,TextInput|null>>({})
  function checked(){
    const {criteria,errors:issues}=validateDraft(form)
    if(!criteria){
      validate(true)
      const first=Object.keys(issues)[0]
      inputs.current[first]?.focus()
      throw Error('fields')
    }
    return criteria
  }
  const stale=syncStatus==='stale'
  const conflict=(v:boolean)=>store.dispatch(search.actions.sync({context:session.context??null,status:v?'stale':'ready'}))
  const [permission,setPermission]=useState('auth.permission')
  useEffect(()=>{
    if(page!=='account'||auth)return
    let mounted=true
    void import('expo-notifications').then(api=>api.getPermissionsAsync()).then(result=>{
      if(mounted)setPermission(result.granted?'auth.allowed':result.status==='denied'?'auth.denied':'auth.unasked')
    }).catch(()=>{})
    return ()=>{mounted=false}
  },[page,auth])
  const [online,available]=useState(warm)
  const scroll=useRef(0),list=useRef<ScrollView>(null)
  React.useSyncExternalStore(session.subscribe??(()=>()=>{}),session.snapshot??(()=>0))
  const registered=session.user?.kind==='REGISTERED'
  const offlineOwner=!session.user&&!!session.privateCache?.has('offlineOwner.'+session.port.uid())
  const canReadStays=(page==='stays'||page==='trips')&&(registered||offlineOwner)
  const stayOffline=canReadStays&&message==='common.offline'
  function close(){
    turnBack()
    open(null);notify('')
    if(auth)go(pendingAction?'home':'account')
    if(!auth)store.dispatch(comparison.actions.remember(null))
  }
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(busy)return true
      turnBack()
      if(flow){leave();return true}
      if(auth||dialog==='logout'){close();return true}
      if(stayId&&!canReadStays){go('stays');return true}
      if(page==='home'||stayId)return false
      if(page==='account'){switchTab(memory.position.from??'home');return true}
      if(page==='chat'&&session.origin){route(session.origin.id);return true}
      if(page==='stays')go(memory.position.trips?'trips':'account');else switchTab('home')
      return true
    })
    return ()=>back.remove()
  },[page,auth,pendingAction,busy,dialog,stayId,canReadStays])
  async function run(work:()=>Promise<void>,quiet=false){
    const before=session.context
    if(!quiet){wait(true);notify('')}
    try{await work()}
    catch(e:any){
      const code=e?.code||e?.message
      if(code==='obsolete'||code==='fields'||quiet&&!mounted.current)return
      if(quiet)available(false)
      if(code==='expired'){
        await session.clear(true)
        conflict(false)
        open('gate')
        notify('auth.expired')
        await session.port.signOut().catch(()=>{})
      }else if(code==='CONTEXT_STALE'){conflict(true);notify('home.stale')}
      else if(code==='INVALID_INPUT')notify('home.invalid')
      else if(code==='fixture')notify('common.fixture')
      else if(code==='auth/email-already-in-use')notify('auth.duplicate')
      else if(code?.startsWith('auth/')&&code!=='auth/network-request-failed')notify(auth==='new'?'auth.failed':'auth.invalid')
      else if(code==='NOT_FOUND'){
        if(before===session.context&&!before?.scope?.stayId){session.context=undefined;conflict(false)}
        notify('home.missing')
      }
      else if(['VERSION_STALE','ACTIVE_BOOKING_EXISTS','AVAILABILITY_CHANGED','QUOTE_CHANGED','QUOTE_EXPIRED'].includes(code))fail(code)
      else if(code==='FORBIDDEN')notify('common.error')
      else notify('common.offline')
    }finally{if(!quiet)wait(false)}
  }
  async function boot(){
    await start()
    if(!mounted.current)return
    if(await session.port.load?.('pendingDetach'))notify('auth.pending')
    if(!session.context&&syncStatus!=='invalid'&&syncStatus!=='unsynced')conflict(false)
    available(true)
  }
  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false}
  },[])
  useEffect(()=>{
    if(auth)return
    void run(async()=>{
      try{await boot()}finally{
        if(page==='home'&&pendingAction){
          const active=validateDraft(form).criteria
          const target=active&&syncStatus!=='unsynced'&&resume(pendingAction,active,pendingAction.action==='save'?pendingAction.selectedRoomIds:[...view.result?.items.map(r=>r.room.id)??[],...groups.flatMap(x=>x.rooms.map(r=>r.room.id))])
          store.dispatch(comparison.actions.remember(null))
          if(target){
            if(session.user?.kind==='REGISTERED'&&target.action==='save'&&target.selectedRoomIds.length)setReview(target.selectedRoomIds)
            else if(session.user?.kind==='REGISTERED'&&target.action==='quote')await (target.rooms?issueQuote(target.selectedRoomIds[0],transaction,undefined,target.rooms):issueQuote(target.selectedRoomIds[0],transaction))
            requestAnimationFrame(()=>list.current?.scrollTo({y:target.scroll,animated:false}))
          }
        }
      }
    },warm)
    const reg=AppState.addEventListener('change',state=>{
      if(state!=='active')void keepSearch()
      if(state==='active'&&session.bind)void session.bind(session.port.uid()).catch(()=>{})
      if(state==='active')void session.detach().then(ok=>{if(ok)notify(old=>old==='auth.pending'?'':old)}).catch(()=>{})
    })
    return ()=>reg.remove()
  },[])
  async function sync(){
    requireSearch(false)
    await session.sync(checked())
    validate(false)
    conflict(false);notify('home.done')
  }
  function gate(action:Intent['action'],selected= view.page==='room'&&view.roomId?[view.roomId]:ids,rooms?:RoomPick[]){
    void run(async()=>{
      if(!view.result||store.getState().comparison.resultSetId!==view.result.resultSetId||
        !selected.length||(rooms?!groups.some(x=>JSON.stringify(picks(x))===JSON.stringify(rooms)):selected.some(id=>!view.result!.items.some(item=>item.room.id===id)))||!session.context||view.dirty||view.contextId!==session.context?.id||view.result.contextRevision!==session.context.revision||Date.parse(view.result.expiresAt)<=Date.now()){store.dispatch(browse.actions.change({dirty:true}));return}
      const criteria=checked()
      if(registered){if(action==='save')setReview(selected);else await (rooms?issueQuote(selected[0],transaction,undefined,rooms):issueQuote(selected[0],transaction));return}
      store.dispatch(comparison.actions.remember({action,...(rooms?{rooms}:{}),sourceRoute:'home',selectedRoomIds:selected,scroll:scroll.current,
        fingerprint:JSON.stringify(criteria),contextId:session.context?.id,revision:session.context?.revision}))
      open('gate')
    })
  }
  async function login(email:string,password:string){
    const pending=pendingAction
    const {criteria}=validateDraft(form)
    store.dispatch(search.actions.sync({context:null,status:'idle'}))
    const status=await session.login(dialog==='new',email.trim(),password,criteria)
    const needsReview=!criteria||status==='unsynced'
    store.dispatch(search.actions.sync({context:session.context??null,status:criteria?status??'ready':'invalid'}))
    // A new account answers a few questions first. A room waiting to be saved or quoted continues on the search page after that.
    if(dialog==='new')router.replace('/onboarding')
    else go(pending||needsReview?'home':'account')
  }
  async function logout(){
    close();store.dispatch(browse.actions.clear());select([]);store.dispatch(search.actions.reset());store.dispatch(catalog.util.resetApiState())
    await session.logout().catch(()=>false)
    go('home')
  }
  const origin=session.origin
  const viewBooking=async()=>{
    if(!origin)return
    const latest=await session.request<Stay>('stays/'+origin.id)
    if(!latest.linkedBookingId){fail('VERSION_STALE');return}
    fail('')
    memory.position.linked={booking:latest.linkedBookingId,stay:origin.id}
    transaction('booking',latest.linkedBookingId)
  }
  const reason=pendingAction?.action==='save'?'auth.saveReason':pendingAction?.action==='quote'?'auth.quoteReason':'auth.accountReason'
  const selectedNames=pendingAction?.rooms?groups.find(x=>JSON.stringify(picks(x))===JSON.stringify(pendingAction.rooms))?.rooms.map(r=>r.quantity+' × '+r.room.name).join(' · '):view.result?.items.filter(x=>pendingAction?pendingAction.selectedRoomIds.includes(x.room.id):ids.includes(x.room.id)||x.room.id===view.roomId).map(x=>x.room.name).join(' · ')
  return {auth,boot,busy,canReadStays,close,conflict,detailReady,dialog,editing,errors,fail,failure,flow,form,gate,go,
    inner,inputs,leave,leaveNotice,list,login,logout,message,notify,offlineOwner,online,open,openNotice,openProfile,origin,page,permission,previous,
    reason,registered,requireSearch,resource,restoreScroll,routeKey,resumePosition,returnToSearch,review,route,run,savedTop,scopeVersion,
    scroll,select,selectedNames,separate,set,setReview,showErrors,stale,stayId,stayOffline,stayReady,sync,syncStatus,
    tabbed,transaction,validate,view,viewBooking}
}
