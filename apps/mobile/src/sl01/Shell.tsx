import {useRouter} from 'expo-router'
import {Provider,useSelector} from 'react-redux'
import {AuthPanel,transferEmail} from './AuthPanel'

import {store,initial,comparison,search,catalog,type State} from './state'
import React,{useEffect,useRef,useState} from 'react'
import {useWindowDimensions,AppState,BackHandler,Image,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {hydrate,session} from './native'
import {validateDraft,resume,toggle,type Intent} from './session'
import {t,vnd,localDate} from './vi'

const {theme:c,geometry:g,typography:font}=require('../../../../packages/design-tokens/Design_Tokens.v1.2.json')
const photos=[require('../../../../packages/design-tokens/assets/IMG-A-01.png'),
  require('../../../../packages/design-tokens/assets/IMG-B-01.png'),require('../../../../packages/design-tokens/assets/IMG-C-01.png'),
  require('../../../../packages/design-tokens/assets/IMG-D-01.png')]
const rooms=[
  ['eba17cc8-d7f3-5907-9851-51972117b504','Phòng Gỗ'],['e7b89a42-fd0d-5928-9399-a2fd10bb238d','Phòng Sáng'],
  ['6ceedc22-a196-53c0-85f0-79df620fd0c5','Phòng Vườn'],['2fe5ca9a-3562-52bc-b95a-6ab1f3b9dc91','Phòng Đơn']]
const tabs=['home','chat','stays','notifications'] as const
type Page=typeof tabs[number]|'account'
const paths={home:'/(tabs)/search',stays:'/(tabs)/stays',notifications:'/(tabs)/notifications',chat:'/(tabs)/assistant',account:'/account'} as const
type Dialog='gate'|'login'|'new'|'logout'|null
type Props={page?:Page,auth?:'login'|'new'}
export default function Shell(props:Props){
  return <Provider store={store}><Screen {...props}/></Provider>
}
function Screen({page='home',auth}:Props){
  const router=useRouter()
  const imageHeight=(useWindowDimensions().width-2*(Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android))/1.65
  const go=(tab:Page)=>router.replace(paths[tab])
  const [dialog,setDialog]=useState<Dialog>(auth??null)
  function open(next:Dialog){
    if(next==='login'||next==='new')router.replace(next==='login'?'/auth/login':'/auth/register')
    else setDialog(next)
  }
  const form=useSelector((s:State)=>s.search.localDraft)
  const ids=useSelector((s:State)=>s.comparison.ids)
  const pendingAction=useSelector((s:State)=>s.comparison.pending)
  const set=(v:typeof initial)=>store.dispatch(search.actions.edit(v))
  const select=(v:string[])=>store.dispatch(comparison.actions.choose({ids:v,fingerprint:JSON.stringify(form)}))
  const [busy,wait]=useState(!auth),[message,notify]=useState('')
  const syncStatus=useSelector((s:State)=>s.search.syncStatus)
  const [showErrors,validate]=useState(syncStatus==='invalid')
  const errors=showErrors?validateDraft(form).errors:{}
  const inputs=useRef<Record<string,TextInput|null>>({})
  function checked(){
    validate(true)
    const {criteria,errors:issues}=validateDraft(form)
    if(!criteria){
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
  const [online,available]=useState(false)
  const scroll=useRef(0),list=useRef<ScrollView>(null)
  const registered=session.user?.kind==='REGISTERED'
  function close(){
    open(null);notify('')
    if(auth)go(pendingAction?'home':'account')
    if(!auth)store.dispatch(comparison.actions.remember(null))
  }
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(busy)return true
      if(auth||dialog==='logout'){close();return true}
      if(page==='home')return false
      go('home');return true
    })
    return ()=>back.remove()
  },[page,auth,pendingAction,busy,dialog])
  async function run(work:()=>Promise<void>){
    wait(true);notify('')
    try{await work()}
    catch(e:any){
      const code=e?.code||e?.message
      if(code==='obsolete'||code==='fields')return
      if(code==='expired'){
        session.clear()
        conflict(false)
        open('gate')
        notify('auth.expired')
        await session.port.signOut().catch(()=>{})
      }else if(code==='CONTEXT_STALE'){conflict(true);notify('home.stale')}
      else if(code==='INVALID_INPUT')notify('home.invalid')
      else if(code==='fixture')notify('common.fixture')
      else if(code==='auth/email-already-in-use')notify('auth.duplicate')
      else if(code?.startsWith('auth/')&&code!=='auth/network-request-failed')notify(auth==='new'?'auth.failed':'auth.invalid')
      else if(code==='NOT_FOUND'){session.context=undefined;conflict(false);notify('home.missing')}
      else if(code==='FORBIDDEN')notify('common.error')
      else notify('common.offline')
    }finally{wait(false)}
  }
  async function boot(){
    await hydrate()
    if(await session.port.load?.('pendingDetach'))notify('auth.pending')
    if(!session.context&&syncStatus!=='invalid'&&syncStatus!=='unsynced')conflict(false)
    await store.dispatch(catalog.endpoints.locations.initiate(undefined,{subscribe:false,forceRefetch:true})).unwrap()
    available(true)
  }
  useEffect(()=>{
    if(auth)return
    void run(async()=>{
      try{await boot()}finally{
        if(page==='home'&&pendingAction){
          const active=validateDraft(form).criteria
          const target=active&&syncStatus!=='unsynced'&&resume(pendingAction,active,rooms.map(r=>r[0]))
          store.dispatch(comparison.actions.remember(null))
          if(target){
            if(session.user?.kind==='REGISTERED')notify(target.action==='save'?'home.resume':'home.quoteResume')
            requestAnimationFrame(()=>list.current?.scrollTo({y:target.scroll,animated:false}))
          }
        }
      }
    })
    const reg=AppState.addEventListener('change',state=>{
      if(state==='active')void session.detach().then(ok=>{if(ok)notify(old=>old==='auth.pending'?'':old)}).catch(()=>{})
    })
    return ()=>reg.remove()
  },[])
  async function sync(){
    await session.sync(checked())
    conflict(false);notify('home.done')
  }
  function gate(action:Intent['action']){
    void run(async()=>{
      const criteria=checked()
      if(registered){notify('home.future');return}
      store.dispatch(comparison.actions.remember({action,sourceRoute:'home',selectedRoomIds:ids,scroll:scroll.current,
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
    close();select([]);store.dispatch(search.actions.reset());store.dispatch(catalog.util.resetApiState())
    await session.logout().catch(()=>false)
    go('home')
  }
  const reason=pendingAction?.action==='save'?'auth.saveReason':pendingAction?.action==='quote'?'auth.quoteReason':'auth.accountReason'
  const summary=[form.checkIn&&localDate(form.checkIn),form.checkOut&&localDate(form.checkOut),
    form.guests&&form.guests+' '+t('home.people'),form.budgetTotalVnd&&vnd(+form.budgetTotalVnd)].filter(Boolean).join(' · ')
  const selectedNames=rooms.filter(([id])=>ids.includes(id)).map(([,name])=>name).join(' · ')
  if(auth)return <SafeAreaView style={styles.root}>
    <AuthPanel register={auth==='new'} busy={busy} message={message} reason={reason}
      onBack={close} switchMode={email=>{transferEmail(email);open(auth==='new'?'login':'new')}}
      submit={(email,password)=>run(()=>login(email,password))}/>
  </SafeAreaView>
  const button=(label:string,press:()=>void,primary=false,disabled=false)=>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled}
      onPress={press} style={({pressed})=>[styles.button,primary&&{backgroundColor:pressed?c.brandPressed:c.brand},
        (busy||disabled)&&{opacity:0.5}]}>
      <Text style={{textAlign:'center',color:primary?c.surface:c.brand,fontSize:16,fontWeight:'600'}}>{t(label)}</Text>
    </Pressable>
  const status=busy||message?<Text accessibilityLiveRegion="polite" style={styles.note}>{t(busy?'common.wait':message)}</Text>:null
  const field=(k:keyof typeof initial,label:string,numeric=false)=><View style={{flexGrow:1,flexBasis:148,minWidth:135,gap:6}}>
    <Text style={styles.label}>{t(label)}</Text>
    <TextInput ref={input=>{inputs.current[k]=input}} accessibilityLabel={t(label)} accessibilityHint={errors[k]?t(errors[k]!):undefined} editable={!busy} keyboardType={numeric?'number-pad':'default'}
      placeholder={numeric?'':t('home.date')} style={styles.input} value={form[k]} onChangeText={v=>{
        set({...form,[k]:v});select([]);notify('')
      }}/>
    {errors[k]&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note}>{t(errors[k]!)}</Text>}
  </View>
  return <SafeAreaView style={styles.root}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView ref={list} keyboardShouldPersistTaps="handled" onScroll={e=>scroll.current=e.nativeEvent.contentOffset.y}
        scrollEventThrottle={32} contentContainerStyle={styles.content}>
        {page!=='account'&&<View style={styles.header}><Text style={styles.wordmark}>TraVi</Text>{button('nav.account',()=>go('account'))}</View>}
        <Text accessibilityRole="header" style={styles.title}>{t(page==='home'?'home.title':'nav.'+page)}</Text>
        {dialog!=='gate'&&status}
        {!online&&!busy&&button('common.retry',()=>void run(boot))}
        {message==='auth.pending'&&button('common.retry',()=>void run(async()=>{if(!await session.detach())notify('auth.pending')}))}
        {page==='home'?<>
          {syncStatus==='unsynced'&&<Text accessibilityRole="alert">{t('home.unsynced')}</Text>}
          <Image style={[styles.image,{height:imageHeight}]} source={photos[0]} accessible={false}/>
          <Text style={styles.place}>{t('home.place')}</Text>
          <Text style={styles.note}>{t('home.fixture')}</Text>
          <View style={styles.row}>{field('checkIn','home.in')}{field('checkOut','home.out')}</View>
          {field('guests','home.guests',true)}{field('budgetTotalVnd','home.money',true)}
          {!!form.budgetTotalVnd&&/^\d+$/.test(form.budgetTotalVnd)&&<Text>{vnd(+form.budgetTotalVnd)}</Text>}
          {stale&&session.context&&<View>
            <Text>{t('home.stale')}</Text>
            <Text>{[session.context.criteria.checkIn,session.context.criteria.checkOut].map(d=>d?localDate(d):'—').join(' → ')} · {session.context.criteria.guests??'—'} {t('home.guests')} · {session.context.criteria.budgetTotalVnd===null?'—':vnd(session.context.criteria.budgetTotalVnd)}</Text>
            {button('home.latest',()=>{const x=session.context!.criteria
              set({checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),budgetTotalVnd:String(x.budgetTotalVnd??'')})
              select([]);conflict(false);notify('')})}
          </View>}
          {button(stale?'home.apply':'home.sync',()=>void run(sync),true,!online)}
          <Text style={styles.place}>{t('home.rooms')}</Text>
          <Text style={styles.note}>{t('home.limit')} · {ids.length}/3</Text>
          {rooms.map(([id,name],i)=><Pressable key={id} disabled={busy} accessibilityRole="checkbox"
            accessibilityLabel={name} accessibilityState={{checked:ids.includes(id)}} onPress={()=>select(toggle(ids,id))}>
            <Image source={photos[i]} style={[styles.image,{height:imageHeight}]}/>
            <Text style={styles.place}>{ids.includes(id)?'✓ ':''}{name}</Text>
          </Pressable>)}
          {!!ids.length&&<View style={styles.summary}>
            <Text style={styles.label}>{t('home.place')} · {ids.length}/3</Text>
            <Text style={styles.note}>{summary}</Text>
            <Text style={styles.label}>{selectedNames}</Text>
          </View>}
          {button('home.save',()=>gate('save'),true,!ids.length||stale)}
          {button('home.quote',()=>gate('quote'),false,ids.length!==1||stale)}
          {!dialog&&status}
        </>:page==='account'?<>
          <Text style={styles.label}>{registered?session.user?.email:t('auth.guest')}</Text>
          {registered?<View style={{gap:12}}>
            {button('nav.stays',()=>go('stays'),true)}
            <Text style={styles.place}>{t('nav.notifications')}</Text>
            <Text style={styles.note}>{t(permission)}</Text>
            {button('auth.settings',()=>notify('auth.simulated'))}
            <Text style={styles.note}>{t('auth.help')}</Text>
            {dialog==='logout'?<View style={styles.summary}>
              <Text style={styles.place}>{t('auth.confirm')}</Text>
              {button('auth.logout',()=>void run(logout),true)}
              {button('auth.stay',close)}
            </View>:button('auth.logout',()=>open('logout'))}
          </View>:button('auth.login',()=>open('login'),true)}
        </>:<Text>{t('home.future')}</Text>}
      </ScrollView>
      <View style={styles.tabs}>{tabs.map(tab=><Pressable key={tab} accessibilityRole="tab" accessibilityState={{selected:page===tab}}
        disabled={busy} onPress={()=>{go(tab);notify('');list.current?.scrollTo({y:0,animated:false})}} style={styles.tab}>
        <Text style={{color:page===tab?c.brand:c.textSecondary,textAlign:'center',fontWeight:'600'}}>{t('nav.'+tab)}</Text>
      </Pressable>)}</View>
    </KeyboardAvoidingView>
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
  </SafeAreaView>
}
const styles=StyleSheet.create({
  header:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',paddingRight:__DEV__?44:0},
  wordmark:{fontSize:22,fontWeight:'700',letterSpacing:-0.6,color:c.brand},
  summary:{padding:16,borderRadius:16,backgroundColor:c.surfaceSubtle,gap:10},
  scrim:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.42)'},
  sheet:{backgroundColor:c.canvas,borderTopLeftRadius:24,borderTopRightRadius:24,maxHeight:'90%'},
  end:{alignItems:'flex-end'},label:{fontWeight:'600',fontSize:16,lineHeight:23,color:c.textPrimary},
  root:{flex:1,backgroundColor:c.canvas},
  content:{padding:Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android,gap:14,paddingBottom:32},
  title:{fontWeight:'700',fontSize:font.screenTitle.size,lineHeight:font.screenTitle.lineHeight,color:c.textPrimary},
  place:{fontSize:font.roomTitle.size,fontWeight:'700',color:c.textPrimary,marginTop:8},
  note:{color:c.textSecondary,fontSize:15,lineHeight:22},
  row:{flexDirection:'row',gap:12,flexWrap:'wrap'},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:12,minHeight:g.minimumTouchHeight,padding:10,fontSize:16,color:c.textPrimary},
  image:{width:'100%',borderRadius:18,backgroundColor:c.surfaceSubtle},
  button:{minHeight:g.minimumTouchHeight,padding:12,borderRadius:14,justifyContent:'center'},
  tabs:{flexDirection:'row',borderTopWidth:1,borderColor:c.divider},
  tab:{flex:1,justifyContent:'center',minHeight:56,paddingVertical:10}
})
