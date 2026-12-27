import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {AccessibilityInfo,Animated,AppState,Modal,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {useEffect,useRef,useState} from 'react'
import {session} from '../../core/session/native'
import {allow,deliver,onTap,permission,type Permission} from './device'
import {ago,type Notice,type NoticeFeed,noticeSchema,type NoticeTarget} from '../../domain/notice'
import {Action} from '../../shared/ui/Action'
import {Outside} from '../../shared/ui/SlideSheet'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

const native={useNativeDriver:true},cacheKey='notices',fresh=30000
type Cached={feed:NoticeFeed,at:number}
const icons:Record<Notice['kind'],MaterialDesignIconsIconName>={BOOKING:'bed-outline',TRIP:'calendar-clock-outline',FLASH_SALE:'flash',DAILY_WEATHER:'weather-partly-cloudy',WEATHER_ALERT:'weather-pouring',SEVERE_WEATHER:'alert',PRICE:'tag-arrow-down-outline',REQUEST:'message-reply-text-outline'}
const spring=(value:Animated.Value,toValue:number,stiffness:number,damping:number)=>Animated.spring(value,{toValue,stiffness,damping,mass:1,...native})
/** The bell squeezes under the finger and springs back. The list grows out of it and settles with a small bounce. */
export function NoticeBell({open}:{open:(notice:NoticeTarget)=>void}){
  const inset=useSafeAreaInsets(),{width}=useWindowDimensions(),uid=session.port.uid()
  const [shown,show]=useState(false),[failed,fail]=useState(false),[,loaded]=useState(0),[device,setDevice]=useState<Permission>()
  const press=useRef(new Animated.Value(0)).current,ring=useRef(new Animated.Value(0)).current,grow=useRef(new Animated.Value(0)).current
  const live=useRef(true),reduced=useRef(false),leaving=useRef(false)
  const cached=()=>session.privateCache.get(cacheKey) as Cached|undefined
  const keep=(raw:unknown)=>{
    const feed=noticeSchema.parse(raw)
    if(uid!==session.port.uid())return
    session.privateCache.set(cacheKey,{feed,at:Date.now()})
    void deliver(feed,()=>uid===session.port.uid())
    if(live.current)loaded(n=>n+1)
    return feed
  }
  async function load(force=false){
    if(!uid||!force&&Date.now()-(cached()?.at??0)<fresh)return cached()?.feed
    try{const feed=keep(await session.request<unknown>('notices'));if(live.current)fail(false);return feed}
    catch{if(live.current)fail(true)}
  }
  useEffect(()=>{
    live.current=true
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{reduced.current=v}).catch(()=>{})
    void load()
    const untap=onTap(id=>id?open({bookingId:id}):toggle())
    const focus=AppState.addEventListener('change',state=>{if(state==='active')void load()})
    return ()=>{live.current=false;focus.remove();untap()}
  },[uid])
  function toggle(){
    show(true);leaving.current=false
    if(reduced.current)grow.setValue(1)
    else{
      grow.setValue(0);ring.setValue(0)
      spring(grow,1,240,17).start()
      Animated.sequence([Animated.timing(ring,{toValue:1,duration:80,...native}),spring(ring,0,320,6)]).start()
    }
    void permission().then(x=>{if(live.current)setDevice(x)}).catch(()=>{})
    // What the guest is looking at now is read. New items stay marked in this list until it closes.
    void load(true).then(feed=>{
      if(feed?.unread)void session.request<unknown>('notices/seen','POST',{until:feed.items[0].at}).then(raw=>{
        const seen=noticeSchema.parse(raw)
        session.privateCache.set(cacheKey,{feed:{...feed,unread:seen.unread},at:Date.now()})
        if(live.current)loaded(n=>n+1)
      }).catch(()=>{})
    })
  }
  function close(after?:()=>void){
    if(leaving.current)return
    leaving.current=true
    const done=()=>{
      const last=cached()
      if(last&&!last.feed.unread)session.privateCache.set(cacheKey,{...last,feed:{...last.feed,items:last.feed.items.map(x=>({...x,unread:false}))}})
      if(live.current)show(false)
      after?.()
    }
    if(reduced.current)done()
    else Animated.timing(grow,{toValue:0,duration:150,...native}).start(done)
  }
  async function enable(){
    const now=await allow().catch(()=>undefined)
    if(live.current&&now)setDevice(now)
    const known=cached()?.feed
    if(now==='granted'&&known)void deliver(known,()=>uid===session.port.uid())
  }
  const feed=cached()?.feed,unread=feed?.unread??0,panel=Math.min(width-72,310)
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={unread?'Thông báo, '+unread+' chưa đọc':'Thông báo'} accessibilityState={{expanded:shown}} hitSlop={6}
      onPressIn={()=>{if(!reduced.current)spring(press,1,500,30).start()}} onPressOut={()=>{if(!reduced.current)spring(press,0,320,9).start()}} onPress={toggle}>
      <Animated.View style={[styles.bell,{transform:[{scale:press.interpolate({inputRange:[0,1],outputRange:[1,.8]})}]}]}>
        <Animated.View style={{transform:[{rotate:ring.interpolate({inputRange:[-1,1],outputRange:['-18deg','18deg']})}]}}><Icon name="bell-outline" size={20} color={c.textPrimary}/></Animated.View>
        {!!unread&&<Text maxFontSizeMultiplier={1.2} style={styles.count}>{unread>9?'9+':unread}</Text>}
      </Animated.View>
    </Pressable>
    {shown&&<Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={()=>close()}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:grow.interpolate({inputRange:[0,1],outputRange:[0,.28],extrapolate:'clamp'})}]}/>
      <Outside close={()=>close()}/>
      <Animated.View accessibilityViewIsModal style={[styles.panel,{top:inset.top+60,width:panel,opacity:grow.interpolate({inputRange:[0,.4],outputRange:[0,1],extrapolate:'clamp'}),
        transform:[{scale:grow.interpolate({inputRange:[0,1],outputRange:[.25,1]})}]}]}>
        <View style={[s.row,{flexWrap:'nowrap',paddingLeft:6}]}><Text accessibilityRole="header" style={{fontSize:14,fontWeight:'700',color:c.textPrimary}}>Thông báo</Text><Action title="" icon="close" label="Đóng thông báo" onPress={()=>close()}/></View>
        {device&&device!=='granted'&&<Pressable accessibilityRole="button" onPress={()=>void enable()} style={({pressed})=>[styles.enable,pressed&&{opacity:.6}]}>
          <Icon name="bell-ring-outline" size={19} color={c.brand}/><Text style={[styles.title,{flex:1,color:c.brand}]}>Bật thông báo trên máy</Text>
        </Pressable>}
        <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:7,padding:2}}>
          {!feed?failed?<Action outline icon="refresh" title="Tải lại thông báo" onPress={()=>void load(true)}/>:<Text style={[s.note,styles.empty]}>Đang tải…</Text>:
            !feed.items.length?<Text style={[s.note,styles.empty]}>Chưa có thông báo nào.</Text>:
            feed.items.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={[item.unread&&'Chưa đọc',item.title,item.body,ago(item.at)].filter(Boolean).join(', ')}
              onPress={()=>close(()=>open(item))} style={({pressed})=>[styles.item,item.unread&&{backgroundColor:c.brandTint,borderColor:c.brand},pressed&&{opacity:.6}]}>
              <Icon name={icons[item.kind]} size={19} color={c.brand}/>
              <View style={{flex:1,gap:1}}><Text style={styles.title}>{item.title}</Text><Text style={styles.body}>{item.body}</Text><Text style={styles.when}>{ago(item.at)}</Text></View>
            </Pressable>)}
        </ScrollView>
      </Animated.View>
    </Modal>}
  </>
}
const styles=StyleSheet.create({
  bell:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',backgroundColor:c.canvas,borderWidth:1,borderColor:c.divider,elevation:2},
  count:{position:'absolute',top:-3,right:-3,minWidth:19,height:19,lineHeight:17,paddingHorizontal:4,borderRadius:10,overflow:'hidden',textAlign:'center',fontSize:11,fontWeight:'700',color:'white',backgroundColor:c.brand},
  panel:{position:'absolute',right:12,maxHeight:'48%',padding:8,borderRadius:22,backgroundColor:c.canvas,elevation:12,transformOrigin:'top right'},
  item:{flexDirection:'row',gap:7,padding:7,borderRadius:14,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas},
  title:{fontSize:13,lineHeight:17,fontWeight:'600',color:c.textPrimary},
  enable:{flexDirection:'row',alignItems:'center',gap:7,minHeight:40,paddingHorizontal:8,marginHorizontal:2,marginBottom:7,borderRadius:14,backgroundColor:c.brandTint},
  body:{fontSize:12.5,lineHeight:17,color:c.textSecondary},
  when:{fontSize:11.5,lineHeight:16,color:c.textSecondary},
  empty:{padding:12,textAlign:'center'}
})
