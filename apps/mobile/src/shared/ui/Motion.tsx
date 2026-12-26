import {AccessibilityInfo,Animated} from 'react-native'
import React,{useEffect,useRef} from 'react'

export function Motion({children,ms}:{children:React.ReactNode,ms:number}){
  const opacity=useRef(new Animated.Value(1)).current
  useEffect(()=>{
    let live=true
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{
      if(live&&!reduced){
        opacity.setValue(0.45)
        Animated.timing(opacity,{toValue:1,duration:ms,useNativeDriver:true}).start()
      }
    }).catch(()=>{})
    return ()=>{live=false;opacity.stopAnimation()}
  },[ms])
  return <Animated.View style={{gap:12,opacity}}>{children}</Animated.View>
}
