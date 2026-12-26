import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {AppState,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {memo,useEffect,useRef,useState} from 'react'
import {vnd} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import {type FlashFeed,type FlashItem,flashSchema} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {HotelCard} from '../../shared/ui/HotelCard'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {countdown} from './countdown'

const cacheKey='home.flash'
export const clock=(iso:string)=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(iso))
export function Countdown({until,offset,done,label}:{until:string,offset:number,done:()=>void,label:string}){
  const left=()=>Date.parse(until)-(Date.now()+offset)
  const [ms,tick]=useState(left),finish=useRef(done)
  finish.current=done
  useEffect(()=>{
    tick(left())
    const timer=setInterval(()=>{const n=left();tick(n);if(n<=0){clearInterval(timer);finish.current()}},1000)
    return ()=>clearInterval(timer)
  },[until,offset])
  return <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
    <Text style={s.note}>{label}</Text><Text accessibilityRole="timer" style={styles.clock}>{countdown(ms)}</Text>
  </View>
}
/** Before its slot opens, a card tells nothing the price could be worked out from. */
export function SaleCard({item,width,live,start,open}:{item:FlashItem,width?:number,live:boolean,start:string,open:()=>void}){
  const sold=item.remaining===0,closed=!live||sold||item.booked
  const state=item.booked?'Bạn đã dùng suất này':sold?'Đã hết suất':live?'Còn '+item.remaining+'/'+item.quota+' suất':'Mở bán lúc '+start
  return <HotelCard room={item.room} name={item.hotelName} place={item.location.label+' · '+item.room.name} width={width} badge={live?'−'+item.percentOff+'%':'−xx%'}
    nightlyVnd={item.nightlyFromVnd} oldVnd={live?item.originalNightlyVnd:undefined} disabled={closed} upcoming={!live} dim={sold||item.booked} open={open}
    label={item.hotelName+', '+item.location.label+', '+(live?'giảm '+item.percentOff+' phần trăm, từ '+vnd(item.nightlyFromVnd)+' mỗi đêm, giá gốc '+vnd(item.originalNightlyVnd):'giá sale chưa công bố')+', '+state}>
    {live&&<View style={styles.track}><View style={[styles.fill,{width:`${100*item.remaining/item.quota}%`}]}/></View>}
    <Text style={styles.state}>{state}</Text>
  </HotelCard>
}
type Slot=FlashFeed['slots'][number]
/** The stored feed, refreshed when the app returns and when a slot opens or ends. */
export function useFlashFeed(busy:boolean,uid:string|null|undefined){
  const [failed,fail]=useState(false),[attempt,again]=useState(0),[,loaded]=useState(0)
  useEffect(()=>{
    if(busy||!uid)return
    let live=true
    fail(false)
    void session.request<unknown>('flash-sales').then(raw=>{
      const feed=flashSchema.parse(raw)
      if(uid!==session.port.uid())return
      session.privateCache.set(cacheKey,{feed,offset:Date.parse(feed.serverTime)-Date.now()})
      if(live)loaded(n=>n+1)
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[busy,uid,attempt])
  const retry=()=>again(n=>n+1)
  useEffect(()=>{
    const listener=AppState.addEventListener('change',state=>{if(state==='active')retry()})
    return ()=>listener.remove()
  },[])
  const cached=session.privateCache.get(cacheKey) as {feed:FlashFeed,offset:number}|undefined
  const offset=cached?.offset??0,now=Date.now()+offset
  return {failed,retry,offset,now,slots:cached?.feed.slots.filter(x=>Date.parse(x.endsAt)>now)}
}
export function SlotTabs({slots,active,now,inset,pick}:{slots:Slot[],active:Slot,now:number,inset:number,pick:(start:string)=>void}){
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-inset}} contentContainerStyle={{paddingHorizontal:inset,gap:8}}>
    {slots.map(x=>{
      const selected=x===active
      return <Pressable key={x.startsAt} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>pick(x.startsAt)}
        style={[styles.slot,selected&&{backgroundColor:c.brandTint,borderColor:c.brand}]}>
        <Text style={[s.label,selected&&{color:c.brand}]}>{clock(x.startsAt)}</Text>
        <Text style={{fontSize:13,color:selected?c.brand:c.textSecondary}}>{Date.parse(x.startsAt)<=now?'Đang diễn ra':'Sắp mở'}</Text>
      </Pressable>
    })}
  </ScrollView>
}
export const FlashSale=memo(function FlashSale({busy,uid,inset,open,all}:{busy:boolean,uid:string|null|undefined,inset:number,open:(item:FlashItem)=>void,all:(start:string)=>void}){
  const {width,fontScale}=useWindowDimensions()
  const {failed,retry,slots,offset,now}=useFlashFeed(busy,uid),[picked,pick]=useState<string>()
  if(!slots)return failed?<Action outline title="Tải lại Flash Sale" icon="refresh" onPress={retry}/>:null
  const slot=slots.find(x=>x.startsAt===picked)??slots[0]
  if(!slot)return null
  const live=Date.parse(slot.startsAt)<=now
  return <View style={{gap:10,marginTop:8}}>
    <View style={s.row}>
      <View style={{flexDirection:'row',alignItems:'center',gap:4}}>
        <Icon name="flash" color={c.brand} size={24}/><Text accessibilityRole="header" style={s.name}>Flash Sale</Text>
      </View>
      <Countdown key={slot.startsAt+live} until={live?slot.endsAt:slot.startsAt} offset={offset} label={live?'Kết thúc sau':'Bắt đầu sau'} done={retry}/>
    </View>
    <SlotTabs slots={slots} active={slot} now={now} inset={inset} pick={pick}/>
    <Pressable accessibilityRole="button" accessibilityLabel={'Xem chi tiết Flash Sale khung '+clock(slot.startsAt)} hitSlop={{top:8,bottom:8}} onPress={()=>all(slot.startsAt)}
      style={({pressed})=>[styles.more,pressed&&{opacity:.6}]}>
      <Text style={styles.moreText}>Xem chi tiết khung {clock(slot.startsAt)}</Text><Icon name="chevron-right" size={18} color={c.brand}/>
    </Pressable>
    <ScrollView key={slot.startsAt} horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-inset}} contentContainerStyle={{paddingHorizontal:inset,paddingBottom:8,gap:12}}>
      {slot.items.map(item=><SaleCard key={item.id} item={item} live={live} start={clock(slot.startsAt)} open={()=>open(item)}
        width={Math.min(width-inset*2,220*Math.max(1,Math.min(fontScale,1.4)))}/>)}
    </ScrollView>
  </View>
})
export const styles=StyleSheet.create({
  tag:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},
  chip:{paddingHorizontal:8,paddingVertical:3,borderRadius:8,overflow:'hidden',fontSize:13,fontWeight:'700',color:'white',backgroundColor:c.brand},
  old:{fontSize:14,color:c.textSecondary,textDecorationLine:'line-through'},
  now:{fontSize:16,fontWeight:'700',color:c.brand},
  clock:{paddingHorizontal:8,paddingVertical:3,borderRadius:8,overflow:'hidden',fontSize:15,fontWeight:'700',fontVariant:['tabular-nums'],color:'white',backgroundColor:c.textPrimary},
  slot:{minHeight:48,minWidth:96,paddingHorizontal:14,paddingVertical:6,alignItems:'center',justifyContent:'center',borderRadius:14,borderWidth:1,borderColor:c.divider},
  track:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:c.brandTint,marginTop:4},
  fill:{height:6,borderRadius:3,backgroundColor:c.brand},
  more:{flexDirection:'row',alignItems:'center',alignSelf:'flex-end',minHeight:28},
  moreText:{fontSize:13,fontWeight:'600',color:c.brand},
  state:{fontSize:13,fontWeight:'600',color:c.textSecondary}
})
