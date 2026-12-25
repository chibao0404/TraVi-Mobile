import {Action,s} from '../sl02/ui'
import {ActiveBooking,Decision,formOf} from '../sl03/Scope'
import type {Stay} from '../sl03/Stays'
import {Transactions} from '../sl04/Transactions'
import {issueQuote,type OpenFlow,type Flow} from '../sl04/data'
import {Account} from './Account'
import {AppHeader,StackHeader} from './Headers'
import {usePublishTabs,useTabSpace,useKeyboard,type Tab} from './TabBar'
import {Assistant} from '../sl06/Assistant'
import {Stays,Review} from '../sl03/Stays'
import {Explore,CatalogDock} from '../sl02/Explore'
import {useRouter} from 'expo-router'
import {Provider,useSelector} from 'react-redux'
import {AuthPanel,transferEmail} from './AuthPanel'

import {store,changeScope,initial,comparison,search,catalog,browse,type State} from './state'
import React,{useEffect,useRef,useState} from 'react'
import {AppState,BackHandler,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native'
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context'
import {hydrate,session} from './native'
import {validateDraft,resume,type Intent} from './session'
import {t,vnd,localDate} from './vi'

const {theme:c,geometry:g,typography:font}=require('../../../../packages/design-tokens/Design_Tokens.v1.2.json')
type Page=Tab|'stays'
const paths={home:'/(tabs)/search',stays:'/(tabs)/stays',notifications:'/(tabs)/notifications',chat:'/(tabs)/assistant',account:'/account'} as const
// Only route position lives here. Private destinations expire with the session.
let position:{generation:number,linked?:{booking:string,stay:string},from?:Tab,booked?:boolean,offsets?:Partial<Record<Page,{key:string,y:number}>>}={generation:-1}
// Tabs remount Shell. A verified session shows its content at once and revalidates behind it.
// Tabs opened during that check share it, so an expired session still reaches the visible one.
type Start={generation:number,uid?:string}
let started:Start|undefined,starting:Start&{work:Promise<void>}|undefined
const current=(at?:Start)=>!!at&&at.generation===session.generation&&at.uid===session.port.uid()
function start(){
  if(starting&&current(starting))return starting.work
  const work=(async()=>{
    await hydrate()
    await store.dispatch(catalog.endpoints.locations.initiate(undefined,{subscribe:false,forceRefetch:true})).unwrap()
    started={generation:session.generation,uid:session.port.uid()}
  })()
  const mine={generation:session.generation,uid:session.port.uid(),work}
  starting=mine
  const done=()=>{if(starting===mine)starting=undefined}
  work.then(done,done)
  return work
}
type Dialog='gate'|'login'|'new'|'logout'|null
type Props={previous?:string,flow?:Flow,resource?:string,stayId?:string,editing?:boolean,page?:Page,auth?:'login'|'new'}
export default function Shell(props:Props){
  return <Provider store={store}><Screen {...props}/></Provider>
}
function Screen({page='home',auth,stayId,editing,flow,resource,previous}:Props){
  const router=useRouter()
  // SafeAreaView pads only after its first frame, which moves the whole page on every tab switch.
  const inset=useSafeAreaInsets()
  const tabSpace=useTabSpace(),keyboard=useKeyboard()
  const root=(floating=false)=>[styles.root,{paddingTop:inset.top,paddingBottom:floating?0:inset.bottom,paddingLeft:inset.left,paddingRight:inset.right}]
  if(position.generation!==session.generation)position={generation:session.generation}
  const transaction:OpenFlow=(next,id,prior)=>{
    if(next==='booking'&&id&&stayId)position.linked={booking:id,stay:stayId}
    else if(next!=='booking'||position.linked?.booking!==id)position.linked=undefined
    if(!position.linked&&next!=='quote')position.booked=true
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
  function leave(){
    if(flow==='quote'){
      const origin=session.privateCache.get('chat.quoteReturn') as {id:string,context?:typeof session.context}|undefined
      session.privateCache.delete('chat.quoteReturn')
      if(origin&&origin.id===resource&&origin.context===session.context)return go('chat')
      if(session.origin?.roomId&&view.page==='start')return route(session.origin.id)
      return go('home')
    }
    const linked=position.linked
    position.linked=undefined
    if(flow==='booking'&&linked&&linked.booking===resource)return route(linked.stay)
    position.booked=true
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
    position.offsets={...position.offsets,[page]:{key:routeKey,y:scroll.current}}

    if(page==='home'&&view.page==='results')store.dispatch(browse.actions.change({scroll:scroll.current}))
    if(tab==='account'&&page!=='stays'&&page!=='account')position.from=page
    go(tab)
  }
  const route=(id?:string,edit=false)=>id?router.replace({pathname:edit?'/stays/[id]/edit':'/stays/[id]',params:{id}}):go('stays')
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
  const routeKey=page==='home'?[view.page,view.roomId,view.result?.resultSetId].join(':'):resource??stayId??page
  const resumePosition=useRef(position.offsets?.[page])
  useEffect(()=>{if(position.offsets)delete position.offsets[page]},[])
  function restoreScroll(_:number,height:number){
    const saved=resumePosition.current
    if(!saved||saved.key!==routeKey||height<saved.y||busy)return
    if(page==='home'&&(view.page==='room'||view.page==='hotel')&&!detailReady.current)return
    if(page==='stays'&&!flow&&!stayReady.current)return
    resumePosition.current=undefined
    list.current?.scrollTo({y:saved.y,animated:false})
  }
  const detailReady=useRef(false),stayReady=useRef(false)
  const inner=page==='home'&&view.page!=='start'
  const ids=useSelector((s:State)=>s.comparison.ids)
  const pendingAction=useSelector((s:State)=>s.comparison.pending)
  const set=(v:typeof initial)=>store.dispatch(search.actions.edit(v))
  const select=(v:string[])=>store.dispatch(comparison.actions.choose({ids:v,fingerprint:JSON.stringify(form)}))
  const [warm]=useState(()=>!auth&&!flow&&!stayId&&page!=='stays'&&!pendingAction&&current(started))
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
  const canReadStays=page==='stays'&&(registered||offlineOwner)
  const stayOffline=canReadStays&&message==='common.offline'
  function close(){
    open(null);notify('')
    if(auth)go(pendingAction?'home':'account')
    if(!auth)store.dispatch(comparison.actions.remember(null))
  }
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(busy)return true
      if(flow){leave();return true}
      if(auth||dialog==='logout'){close();return true}
      if(stayId&&!canReadStays){go('stays');return true}
      if(page==='home'||stayId)return false
      if(page==='account'){switchTab(position.from??'home');return true}
      if(page==='chat'&&session.origin){route(session.origin.id);return true}
      if(page==='stays')go('account');else switchTab('home')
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
          const target=active&&syncStatus!=='unsynced'&&resume(pendingAction,active,pendingAction.action==='save'?pendingAction.selectedRoomIds:view.result?.items.map(r=>r.room.id)??[])
          store.dispatch(comparison.actions.remember(null))
          if(target){
            if(session.user?.kind==='REGISTERED'&&target.action==='save'&&target.selectedRoomIds.length)setReview(target.selectedRoomIds)
            else if(session.user?.kind==='REGISTERED'&&target.action==='quote')await issueQuote(target.selectedRoomIds[0],transaction)
            requestAnimationFrame(()=>list.current?.scrollTo({y:target.scroll,animated:false}))
          }
        }
      }
    },warm)
    const reg=AppState.addEventListener('change',state=>{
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
  function gate(action:Intent['action'],selected= view.page==='room'&&view.roomId?[view.roomId]:ids){
    void run(async()=>{
      if(!view.result||store.getState().comparison.resultSetId!==view.result.resultSetId||
        !selected.length||selected.some(id=>!view.result!.items.some(item=>item.room.id===id))||!session.context||view.dirty||view.contextId!==session.context?.id||view.result.contextRevision!==session.context.revision||Date.parse(view.result.expiresAt)<=Date.now()){store.dispatch(browse.actions.change({dirty:true}));return}
      const criteria=checked()
      if(registered){if(action==='save')setReview(selected);else await issueQuote(selected[0],transaction);return}
      store.dispatch(comparison.actions.remember({action,sourceRoute:'home',selectedRoomIds:selected,scroll:scroll.current,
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
    go(pending||needsReview?'home':'account')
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
    position.linked={booking:latest.linkedBookingId,stay:origin.id}
    transaction('booking',latest.linkedBookingId)
  }
  const reason=pendingAction?.action==='save'?'auth.saveReason':pendingAction?.action==='quote'?'auth.quoteReason':'auth.accountReason'
  const selectedNames=view.result?.items.filter(x=>pendingAction?pendingAction.selectedRoomIds.includes(x.room.id):ids.includes(x.room.id)||x.room.id===view.roomId).map(x=>x.room.name).join(' · ')
  if(auth)return <View style={root()}>
    <AuthPanel register={auth==='new'} busy={busy} message={message} reason={reason}
      onBack={close} switchMode={email=>{transferEmail(email);open(auth==='new'?'login':'new')}}
      submit={(email,password)=>run(()=>login(email,password))}/>
  </View>
  const button=(label:string,press:()=>void,primary=false,disabled=false)=>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled}
      onPress={press} style={({pressed})=>[styles.button,primary&&{backgroundColor:pressed?c.brandPressed:c.brand},
        (busy||disabled)&&{opacity:0.5}]}>
      <Text style={{textAlign:'center',color:primary?c.surface:c.brand,fontSize:16,fontWeight:'600'}}>{t(label)}</Text>
    </Pressable>
  const status=busy&&flow?<View style={{gap:14}}><StackHeader title={flow==='result'?'Kết quả yêu cầu':flow==='quote'?'Báo giá':'Chi tiết đặt phòng'} back={leave} busy/><Text accessibilityLiveRegion="polite" style={styles.note}>Đang kiểm tra dữ liệu từ máy chủ…</Text></View>:busy||message?<Text accessibilityLiveRegion="polite" style={styles.note}>{t(busy?'common.wait':message)}</Text>:null
  const field=(k:'checkIn'|'checkOut'|'guests'|'budgetTotalVnd',label:string,numeric=false)=><View style={{flexGrow:1,flexBasis:148,minWidth:135,gap:6}}>
    <Text style={styles.label}>{t(label)}</Text>
    <TextInput ref={input=>{inputs.current[k]=input}} accessibilityLabel={t(label)} accessibilityHint={errors[k]?t(errors[k]!):undefined} editable={!busy} keyboardType={numeric?'number-pad':'default'}
      placeholder={numeric?'':t('home.date')} style={styles.input} value={form[k]} onChangeText={v=>{
        set({...form,[k]:v});if(view.result)store.dispatch(browse.actions.change({dirty:true}));notify('')
      }}/>
    {errors[k]&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note}>{t(errors[k]!)}</Text>}
  </View>
  return <View style={root(tabbed&&!keyboard)}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS==='ios'?'padding':page==='chat'?'height':undefined}>
      {page==='chat'?<View style={{flex:1,paddingBottom:keyboard?0:tabSpace}}><Assistant feedback={<>{dialog!=='gate'&&status}{!online&&!busy&&button('common.retry',()=>void run(boot))}</>} key={session.generation} online={online} home={()=>go('home')} booking={id=>transaction('booking',id)} quote={id=>{if(registered)void run(()=>issueQuote(id,(next,key,prior)=>{
        if(next==='quote'&&key)session.privateCache.set('chat.quoteReturn',{id:key,context:session.context})
        transaction(next,key,prior)
      }));else {const view=store.getState().browse;store.dispatch(comparison.actions.remember({action:'quote',sourceRoute:'home',selectedRoomIds:[id],scroll:0,fingerprint:JSON.stringify(session.context?.criteria),contextId:view.contextId,revision:session.context?.revision}));open('gate')}}}/></View>:<ScrollView ref={list} onContentSizeChange={restoreScroll} onScrollBeginDrag={()=>{resumePosition.current=undefined}} keyboardShouldPersistTaps="handled" onScroll={e=>scroll.current=e.nativeEvent.contentOffset.y}
        scrollEventThrottle={32} contentContainerStyle={[styles.content,tabbed&&{paddingBottom:tabSpace+16}]}>
        {!flow&&(page==='notifications'||page==='account')&&<AppHeader/>}
        {page==='stays'&&!flow&&!stayId&&<StackHeader title={t('nav.stays')} back={()=>go('account')} busy={busy}/>}
        {page==='stays'&&flow&&!busy&&!canReadStays&&<StackHeader title={t('nav.stays')} back={leave}/>}
        {stayId&&!canReadStays&&<StackHeader title={t('nav.stays')} back={()=>go('stays')}/>}
        {!flow&&!stayId&&page!=='home'&&page!=='account'&&page!=='stays'&&<Text accessibilityRole="header" style={styles.title}>{t('nav.'+page)}</Text>}
        {page!=='home'&&!stayOffline&&dialog!=='gate'&&message!=='home.done'&&message!=='auth.simulated'&&status}
        {page!=='home'&&!stayOffline&&!online&&!busy&&button('common.retry',()=>void run(boot))}
        {message==='auth.pending'&&button('common.retry',()=>void run(async()=>{if(!await session.detach())notify('auth.pending')}))}
        {page==='home'?<>
          {syncStatus==='unsynced'&&<Text accessibilityRole="alert">{t('home.unsynced')}</Text>}
          <Explore key={scopeVersion} separate={separate} stay={()=>route(origin?.id)} feedback={<>
            {dialog!=='gate'&&message!=='home.done'&&status}
            {inner&&stale&&<Action outline title="Đối chiếu nhu cầu" onPress={()=>store.dispatch(browse.actions.change({page:'start',ready:false}))}/>}
            {!online&&!busy&&button('common.retry',()=>void run(boot))}
          </>} restored={()=>{detailReady.current=true;restoreScroll(0,Infinity)}} assistant={()=>go('chat')}
            invalid={field=>{validate(true);requireSearch(true);requestAnimationFrame(()=>inputs.current[field]?.focus())}}
            recover={error=>void run(async()=>{throw error})}
            busy={busy} gate={gate} list={list} scroll={scroll} showForm={stale||showErrors||syncStatus==='invalid'||syncStatus==='unsynced'}>
          <View style={styles.row}>{field('checkIn','home.in')}{field('checkOut','home.out')}</View>
          {field('guests','home.guests',true)}{field('budgetTotalVnd','home.money',true)}
          {!!form.budgetTotalVnd&&/^\d+$/.test(form.budgetTotalVnd)&&<Text>{vnd(+form.budgetTotalVnd)}</Text>}
          {stale&&session.context&&<View>
            <Text>{t('home.stale')}</Text>
            <Text>{[session.context.criteria.checkIn,session.context.criteria.checkOut].map(d=>d?localDate(d):'—').join(' → ')} · {session.context.criteria.guests??'—'} {t('home.guests')} · {session.context.criteria.budgetTotalVnd===null?'—':vnd(session.context.criteria.budgetTotalVnd)}</Text>
            {button('home.latest',()=>{const x=session.context!.criteria
              set({locationId:x.locationId,filters:{sort:x.sort,mandatory:x.mandatory,preferences:x.preferences},checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),budgetTotalVnd:String(x.budgetTotalVnd??'')})
              select([]);conflict(false);notify('')})}
          </View>}
          {message==='home.done'&&status}
          {button(stale?'home.apply':'home.sync',()=>void run(sync),true,!online)}
          </Explore>
        </>:page==='account'?<Account offlineOwner={offlineOwner} registered={registered} email={registered?session.user?.email:null}
          busy={busy} permission={permission} stays={booked=>{position.booked=booked;position.linked=undefined;go('stays')}} settings={()=>notify('auth.simulated')}
          simulated={message==='auth.simulated'} login={()=>open('login')} requestLogout={()=>open('logout')}
          confirming={dialog==='logout'} cancel={close} logout={()=>void run(logout)}/>:page==='stays'?busy?null:canReadStays?flow?<Transactions key={flow+resource+session.generation} kind={flow} id={resource} previous={previous} search={returnToSearch} separate={criteria=>separate(formOf(criteria))} latest={id=>route(id)} open={transaction} back={leave}/>:<Stays transaction={transaction} loaded={()=>{stayReady.current=true;restoreScroll(0,Infinity)}} position={position} retry={()=>void run(boot)} key={(stayId??'list')+String(editing)+session.generation} top={()=>list.current?.scrollTo({y:0,animated:false})} stayId={stayId} editing={editing} route={route} recover={()=>setReview([])} home={()=>go('home')} chat={()=>go('chat')}/>:button('auth.login',()=>open('login'),true):<Text>{t('home.future')}</Text>}
      </ScrollView>}
      {review&&registered&&<Review ids={review} close={()=>setReview(undefined)} open={row=>{setReview(undefined);position.booked=false;route(row.id)}}/>}
      {inner&&!busy&&<CatalogDock gate={gate} scroll={scroll}/>}
    </KeyboardAvoidingView>
    {failure==='ACTIVE_BOOKING_EXISTS'&&origin?<ActiveBooking criteria={origin.criteria} close={()=>fail('')}
      add={()=>separate(form)} view={()=>void run(viewBooking)}/>:!!failure&&<Decision title={failure==='VERSION_STALE'?'Kỳ lưu trú đã thay đổi':failure==='AVAILABILITY_CHANGED'?'Phòng không còn phù hợp':'Cần báo giá mới'} close={()=>fail('')}>
        <Text style={s.note}>Kiểm tra lại thông tin mới nhất trước khi tiếp tục.</Text>
        {failure==='VERSION_STALE'&&origin&&<Action solid title="Xem kỳ mới nhất" onPress={()=>{fail('');route(origin.id)}}/>}
        {failure!=='VERSION_STALE'&&<Action solid title="Tìm phòng khác" onPress={()=>{fail('');returnToSearch(true)}}/>}
        <Action outline title="Tìm riêng" onPress={()=>separate(form)}/>
    </Decision>}
    <Modal visible={dialog==='gate'} transparent animationType="none" onRequestClose={close}>
      <View style={styles.scrim}>
        <SafeAreaView edges={['bottom','left','right']} style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.end}>{button('common.close',close)}</View>
            <Text accessibilityRole="header" style={styles.title}>{t('auth.gate')}</Text>
            {message==='auth.expired'&&status}
            <Text style={styles.label}>{t(reason)}</Text>
            <Text style={styles.note}>{t('auth.reason')}</Text>
            {!!selectedNames&&<Text style={styles.label}>{selectedNames}</Text>}
            {button('auth.login',()=>open('login'),true)}
            {button('auth.continue',close)}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </View>
}
const styles=StyleSheet.create({
  scrim:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.42)'},
  sheet:{backgroundColor:c.canvas,borderTopLeftRadius:24,borderTopRightRadius:24,maxHeight:'90%'},
  end:{alignItems:'flex-end'},label:{fontWeight:'600',fontSize:16,lineHeight:23,color:c.textPrimary},
  root:{flex:1,backgroundColor:c.canvas},
  content:{padding:Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android,gap:14,paddingBottom:32},
  title:{fontWeight:'700',fontSize:font.screenTitle.size,lineHeight:font.screenTitle.lineHeight,color:c.textPrimary},
  note:{color:c.textSecondary,fontSize:15,lineHeight:22},
  row:{flexDirection:'row',gap:12,flexWrap:'wrap'},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:12,minHeight:g.minimumTouchHeight,padding:10,fontSize:16,color:c.textPrimary},
  button:{minHeight:g.minimumTouchHeight,padding:12,borderRadius:14,justifyContent:'center'},
})
