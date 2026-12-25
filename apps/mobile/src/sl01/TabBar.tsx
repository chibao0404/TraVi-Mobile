import React,{useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {AccessibilityInfo,Animated,Keyboard,Pressable,StyleSheet,View,useWindowDimensions} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {c} from '../sl02/ui'
import {t} from './vi'

const tabs=[
  ['home','magnify'],['chat','chat-outline'],['notifications','bell-outline'],['account','account-outline']
] as const
export type Tab=typeof tabs[number][0]
type Bar={active:Tab,busy:boolean}

// Every tab route mounts its own Shell. The bar lives above the routes, so its motion
// is never cut by a remount. The visible Shell only publishes what the bar should show.
let bar:Bar|undefined,owner:object|undefined,select:(tab:Tab)=>void=()=>{}
const listeners=new Set<()=>void>()
const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}}
function show(next?:Bar){
  if(bar?.active===next?.active&&bar?.busy===next?.busy)return
  bar=next
  for(const fn of listeners)fn()
}
export function usePublishTabs(next:Bar|undefined,onSelect:(tab:Tab)=>void){
  const me=useRef({}).current
  useLayoutEffect(()=>{owner=me;select=onSelect;show(next)})
  useLayoutEffect(()=>()=>{if(owner===me){owner=undefined;show()}},[])
}

const height=62,pad=4
const gap=(bottom:number)=>Math.max(bottom+4,16)
/** Space a screen keeps free at its bottom edge for the floating bar. */
export const useTabSpace=()=>gap(useSafeAreaInsets().bottom)+height+12
export function useKeyboard(){
  const [open,set]=useState(false)
  useEffect(()=>{
    const on=Keyboard.addListener('keyboardDidShow',()=>set(true)),off=Keyboard.addListener('keyboardDidHide',()=>set(false))
    return ()=>{on.remove();off.remove()}
  },[])
  return open
}
function useReduced(){
  const reduced=useRef(false)
  useEffect(()=>{
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{reduced.current=v}).catch(()=>{})
    const change=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{reduced.current=v})
    return ()=>change?.remove()
  },[])
  return reduced
}

export function TabBar(){
  const state=useSyncExternalStore(subscribe,()=>bar)
  const keyboard=useKeyboard()
  return state&&!keyboard?<Floating {...state}/>:null
}
const native={useNativeDriver:true}
function Floating({active,busy}:Bar){
  const inset=useSafeAreaInsets(),window=useWindowDimensions(),reduced=useReduced()
  const width=Math.min(window.width-inset.left-inset.right-40,420),cell=(width-2*pad)/tabs.length
  const index=tabs.findIndex(([tab])=>tab===active)
  const at=useRef(new Animated.Value(index)).current,stretch=useRef(new Animated.Value(0)).current
  const press=useRef(new Animated.Value(0)).current,enter=useRef(new Animated.Value(0)).current
  const previous=useRef(index)
  useEffect(()=>{Animated.spring(enter,{toValue:1,stiffness:260,damping:26,mass:1,...native}).start()},[])
  useEffect(()=>{
    if(previous.current===index)return
    previous.current=index
    if(reduced.current){at.setValue(index);return}
    // Mounting the next screen can hold the UI thread for a few frames. Slide once it is drawn.
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
      Animated.parallel([
        Animated.spring(at,{toValue:index,stiffness:230,damping:25,mass:1,...native}),
        Animated.sequence([
          Animated.timing(stretch,{toValue:1,duration:110,...native}),
          Animated.spring(stretch,{toValue:0,stiffness:200,damping:18,mass:1,...native})
        ])
      ]).start()
    })})
    return ()=>cancelAnimationFrame(frame)
  },[index])
  const hold=(toValue:number)=>{if(!reduced.current)Animated.spring(press,{toValue,stiffness:400,damping:28,mass:1,...native}).start()}
  return <View pointerEvents="box-none" style={[styles.place,{bottom:gap(inset.bottom)}]}>
    <Animated.View accessibilityRole="tablist" style={[styles.bar,{width,opacity:enter,transform:[
      {translateY:enter.interpolate({inputRange:[0,1],outputRange:[24,0]})},
      {scale:press.interpolate({inputRange:[0,1],outputRange:[1,1.025]})}
    ]}]}>
      <Animated.View pointerEvents="none" testID="tab-pill" style={[styles.pill,{width:cell,transform:[
        {translateX:Animated.multiply(at,cell)},
        {scaleX:stretch.interpolate({inputRange:[0,1],outputRange:[1,1.16]})},
        {scaleY:stretch.interpolate({inputRange:[0,1],outputRange:[1,.92]})}
      ]}]}/>
      {tabs.map(([tab,icon],i)=>{
        // The brand layer follows the pill, so colour arrives with it instead of switching.
        const lit=at.interpolate({inputRange:[i-1,i,i+1],outputRange:[0,1,0],extrapolate:'clamp'})
        const layer=(color:string)=><>
          <Icon name={icon} size={24} color={color}/>
          <Animated.Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label,{color}]}>{t('nav.'+tab)}</Animated.Text>
        </>
        return <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={t('nav.'+tab)}
          accessibilityState={{selected:active===tab,disabled:busy}} disabled={busy}
          onPressIn={()=>hold(1)} onPressOut={()=>hold(0)} onPress={()=>select(tab)} style={styles.tab}>
          <Animated.View style={[styles.face,{opacity:Animated.subtract(1,lit)}]}>{layer(c.textSecondary)}</Animated.View>
          <Animated.View aria-hidden pointerEvents="none" importantForAccessibility="no-hide-descendants"
            style={[StyleSheet.absoluteFill,styles.face,{opacity:lit}]}>{layer(c.brand)}</Animated.View>
        </Pressable>
      })}
    </Animated.View>
  </View>
}
const styles=StyleSheet.create({
  place:{position:'absolute',left:0,right:0,alignItems:'center'},
  bar:{height,padding:pad,borderRadius:height/2,flexDirection:'row',backgroundColor:'rgba(255,255,255,0.97)',
    boxShadow:'0px 8px 28px rgba(34,34,34,0.16), 0px 1px 4px rgba(34,34,34,0.10)'},
  pill:{position:'absolute',left:pad,top:pad,bottom:pad,borderRadius:height/2-pad,backgroundColor:c.brandTint},
  tab:{flex:1},
  face:{flex:1,alignItems:'center',justifyContent:'center',gap:1},
  label:{fontSize:11,fontWeight:'600',textAlign:'center'}
})
