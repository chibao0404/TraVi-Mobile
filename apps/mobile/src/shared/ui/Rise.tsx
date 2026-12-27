import {AccessibilityInfo,Animated,Easing,type LayoutChangeEvent,useWindowDimensions} from 'react-native'
import React,{useLayoutEffect,useRef} from 'react'
import {cameBack} from './turn'

/** True when the guest asked the phone for less motion. */
export const calmMotion=()=>reduced
let reduced=false
void AccessibilityInfo.isReduceMotionEnabled?.()?.then(v=>{reduced=v}).catch(()=>{})
AccessibilityInfo.addEventListener?.('reduceMotionChanged',v=>{reduced=v})

/** Content fades in while moving up a little. It plays again when `on` changes, without remounting. */
export function Rise({children,on,order=0,gap,onLayout}:{children:React.ReactNode,on?:string,order?:number,gap?:number,onLayout?:(e:LayoutChangeEvent)=>void}){
  const at=useRef(new Animated.Value(reduced?1:0)).current
  useLayoutEffect(()=>{
    // A page reached with Back already slides in.
    if(reduced||cameBack()){at.setValue(1);return}
    at.setValue(0)
    // Only the first few items of a list wait for their turn, so a long list never feels slow.
    const motion=Animated.timing(at,{toValue:1,duration:280,delay:Math.min(order,5)*55,easing:Easing.out(Easing.cubic),useNativeDriver:true})
    motion.start()
    return ()=>motion.stop()
  },[on])
  return <Animated.View onLayout={onLayout} style={{gap,opacity:at,transform:[{translateY:at.interpolate({inputRange:[0,1],outputRange:[14,0]})}]}}>{children}</Animated.View>
}
/** The page reached with Back slides in from the left. `on` names the page. */
export function Slide({children,on}:{children:React.ReactNode,on:string}){
  const {width}=useWindowDimensions(),at=useRef(new Animated.Value(0)).current
  useLayoutEffect(()=>{
    if(reduced||!cameBack()){at.setValue(0);return}
    at.setValue(-width)
    const motion=Animated.timing(at,{toValue:0,duration:300,easing:Easing.out(Easing.cubic),useNativeDriver:true})
    motion.start()
    return ()=>motion.stop()
  },[on])
  return <Animated.View style={{flex:1,transform:[{translateX:at}]}}>{children}</Animated.View>
}
