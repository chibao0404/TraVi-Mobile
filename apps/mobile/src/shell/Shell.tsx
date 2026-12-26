import {useCallback,useState} from 'react'
import {KeyboardAvoidingView,Linking,Platform,ScrollView,StatusBar,Text,View} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {Provider} from 'react-redux'
import {t} from '../core/i18n/vi'
import {session} from '../core/session/native'
import {store} from '../data/store'
import {Account} from '../features/account/Account'
import {AuthPanel,transferEmail} from '../features/auth/AuthPanel'
import {CatalogDock} from '../features/search/CatalogDock'
import {Review} from '../features/stays/Review'
import {NoticeBell} from '../features/notices/NoticeBell'
import {CoverHost} from '../shared/ui/Cover'
import {AppHeader,HeaderEnd,StackHeader} from '../shared/ui/Headers'
import {c} from '../shared/ui/tokens'
import {useKeyboard} from '../shared/ui/useKeyboard'
import {GateSheet} from './components/GateSheet'
import {RequestFailure} from './components/RequestFailure'
import {shellButton} from './components/shell-button'
import {StatusNote} from './components/StatusNote'
import {memory} from './route-memory'
import {margin,styles} from './shell.styles'
import {useTabSpace} from './TabBar'
import {ChatTab} from './tabs/ChatTab'
import {SearchTab} from './tabs/SearchTab'
import {StaysTab} from './tabs/StaysTab'
import {TripsTab} from './tabs/TripsTab'
import {type ShellProps,useShell} from './useShell'

const coverHeight=120
export default function Shell(props:ShellProps){
  return <Provider store={store}><Screen {...props}/></Provider>
}
function Screen(props:ShellProps){
  const model=useShell(props)
  const {auth,boot,busy,canReadStays,close,dialog,flow,gate,go,inner,leave,list,login,logout,message,notify,
    offlineOwner,online,open,page,permission,reason,registered,restoreScroll,resumePosition,review,route,run,scroll,
    setReview,stayId,stayOffline,tabbed,transaction}=model
  // SafeAreaView pads only after its first frame, which moves the whole page on every tab switch.
  const inset=useSafeAreaInsets()
  const tabSpace=useTabSpace(),keyboard=useKeyboard()
  // On the search tab a photo may reach behind the status bar. Once it is scrolled away, a strip keeps the clock readable.
  const [covered,setCovered]=useState(false),[past,setPast]=useState(false)
  const cover=useCallback((shown:boolean)=>{setCovered(shown);setPast(false)},[])
  const bleed=page==='home',dark=bleed&&covered&&!past
  const root=(floating=false,full=false)=>[styles.root,{paddingTop:full?0:inset.top,paddingBottom:floating?0:inset.bottom,paddingLeft:inset.left,paddingRight:inset.right}]
  if(auth)return <View style={root()}><StatusBar barStyle="dark-content"/>
    <AuthPanel register={auth==='new'} busy={busy} message={message} reason={reason}
      onBack={close} switchMode={email=>{transferEmail(email);open(auth==='new'?'login':'new')}}
      submit={(email,password)=>run(()=>login(email,password))}/>
  </View>
  const button=shellButton(busy)
  const bell=tabbed?<NoticeBell open={notice=>notice.bookingId?transaction('booking',notice.bookingId):page==='home'?list.current?.scrollTo({y:0,animated:true}):go('home')}/>:null
  return <HeaderEnd value={bell}><CoverHost value={cover}><View style={[root(tabbed&&!keyboard,bleed),page==='chat'&&{backgroundColor:c.surfaceSubtle}]}>
    <StatusBar barStyle={dark?'light-content':'dark-content'}/>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS==='ios'?'padding':page==='chat'?'height':undefined}>
      {page==='chat'?<View style={{flex:1,paddingBottom:keyboard?0:tabSpace}}><ChatTab model={model}/></View>:<ScrollView ref={list} onContentSizeChange={restoreScroll} onScrollBeginDrag={()=>{resumePosition.current=undefined}} keyboardShouldPersistTaps="handled" onScroll={e=>{const y=e.nativeEvent.contentOffset.y;scroll.current=y;setPast(y>coverHeight)}}
        scrollEventThrottle={32} contentContainerStyle={[styles.content,bleed&&{paddingTop:inset.top+margin},tabbed&&{paddingBottom:tabSpace+16}]}>
        {!flow&&(page==='trips'||page==='account')&&<AppHeader/>}
        {page==='stays'&&!flow&&!stayId&&<StackHeader title={t('nav.stays')} back={()=>go(memory.position.trips?'trips':'account')} busy={busy}/>}
        {page==='stays'&&flow&&!busy&&!canReadStays&&<StackHeader title={t('nav.stays')} back={leave}/>}
        {stayId&&!canReadStays&&<StackHeader title={t('nav.stays')} back={()=>go('stays')}/>}
        {!flow&&!stayId&&page!=='home'&&page!=='account'&&page!=='stays'&&<Text accessibilityRole="header" style={styles.title}>{t('nav.'+page)}</Text>}
        {page!=='home'&&!stayOffline&&dialog!=='gate'&&message!=='home.done'&&<StatusNote model={model}/>}
        {page!=='home'&&!stayOffline&&!online&&!busy&&button('common.retry',()=>void run(boot))}
        {message==='auth.pending'&&button('common.retry',()=>void run(async()=>{if(!await session.detach())notify('auth.pending')}))}
        {page==='home'?<SearchTab model={model}/>
          :page==='account'?<Account offlineOwner={offlineOwner} registered={registered} email={registered?session.user?.email:null}
          busy={busy} permission={permission} stays={booked=>{memory.position.booked=booked;memory.position.linked=undefined;memory.position.trips=false;go('stays')}} settings={()=>void Linking.openSettings().catch(()=>notify('common.error'))}
          login={()=>open('login')} requestLogout={()=>open('logout')}
          confirming={dialog==='logout'} cancel={close} logout={()=>void run(logout)}/>:page==='trips'?<TripsTab model={model}/>:page==='stays'?<StaysTab model={model}/>:<Text>{t('home.future')}</Text>}
      </ScrollView>}
      {review&&registered&&<Review ids={review} close={()=>setReview(undefined)} open={row=>{setReview(undefined);memory.position.booked=false;route(row.id)}}/>}
      {inner&&!busy&&<CatalogDock gate={gate} scroll={scroll}/>}
    </KeyboardAvoidingView>
    {bleed&&!dark&&<View pointerEvents="none" style={{position:'absolute',top:0,left:0,right:0,height:inset.top,backgroundColor:c.canvas}}/>}
    <RequestFailure model={model}/>
    <GateSheet model={model}/>
  </View></CoverHost></HeaderEnd>
}
