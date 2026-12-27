import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {AccessibilityInfo,Animated,Easing,Keyboard,KeyboardAvoidingView,Modal,Pressable,StyleSheet,useWindowDimensions} from 'react-native'
import React,{useEffect,useRef} from 'react'
import {c,motionMs} from './tokens'

const native={useNativeDriver:true}
/** The dark area around a sheet or dialog. A tap closes the keyboard first, then the top layer, like the back button.
 * Screen readers skip it, because every layer has its own close button. */
export function Outside({close,busy=false}:{close:()=>void,busy?:boolean}){
  return <Pressable testID="outside" accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill}
    onPress={()=>{if(Keyboard.isVisible())Keyboard.dismiss();else if(!busy)close()}}/>
}
/** Bottom sheet that slides both ways. `leave` plays the exit first, then runs the action.
 * The window covers the system bars from its first frame, so nothing jumps when the insets arrive. */
export function SlideSheet({close,fill,busy=false,children}:{busy?:boolean,close:()=>void,fill?:boolean,children:(leave:(after:()=>void)=>void)=>React.ReactNode}){
  const insets=useSafeAreaInsets(),{height:screen}=useWindowDimensions()
  const shown=useRef(new Animated.Value(0)).current,travel=useRef(new Animated.Value(screen)).current
  const state=useRef({visible:false,leaving:false,reduced:false,mounted:true}).current
  useEffect(()=>{
    state.mounted=true
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{state.reduced=v}).catch(()=>{})
    return ()=>{state.mounted=false;shown.stopAnimation()}
  },[])
  function enter(height:number){
    // Later layouts, such as the keyboard, must not move a running slide.
    if(state.leaving||state.visible)return
    travel.setValue(height)
    state.visible=true
    if(state.reduced)shown.setValue(1)
    else Animated.timing(shown,{toValue:1,duration:motionMs.filterOpen,easing:Easing.out(Easing.cubic),...native}).start()
  }
  function leave(after:()=>void){
    if(state.leaving)return
    if(!state.visible||state.reduced)return after()
    state.leaving=true
    Animated.timing(shown,{toValue:0,duration:180,easing:Easing.in(Easing.quad),...native}).start(()=>{
      if(!state.mounted)return
      after()
      // The owner normally removes the sheet now. If it stays, show it again instead of blocking the screen.
      setTimeout(()=>{if(state.mounted){state.leaving=false;shown.setValue(1)}},400)
    })
  }
  return <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={()=>{if(!busy)leave(close)}}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:Animated.multiply(shown,0.4)}]}/>
    <KeyboardAvoidingView behavior="padding" style={{flex:1,justifyContent:'flex-end'}}>
      <Outside busy={busy} close={()=>leave(close)}/>
      <Animated.View testID="slide-sheet" accessibilityViewIsModal onLayout={e=>enter(e.nativeEvent.layout.height)}
        style={{maxHeight:'90%',height:fill?'90%':undefined,backgroundColor:c.canvas,borderTopLeftRadius:28,borderTopRightRadius:28,
          paddingTop:8,paddingHorizontal:12,paddingBottom:insets.bottom+8,transform:[{translateY:Animated.multiply(Animated.subtract(1,shown),travel)}]}}>
        {children(leave)}
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>
}
