import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {ActivityIndicator,Animated,Pressable,StyleSheet,Text} from 'react-native'
import {useEffect,useRef} from 'react'
import {s} from './styles'
import {c} from './tokens'

/** Selection colour fades in and out on the native thread. An icon that turns into the check keeps the width. */
function Tint({on}:{on:boolean}){
  const opacity=useRef(new Animated.Value(on?1:0)).current,first=useRef(true)
  useEffect(()=>{
    if(first.current){first.current=false;return}
    Animated.timing(opacity,{toValue:on?1:0,duration:150,useNativeDriver:true}).start()
  },[on])
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,s.tint,{opacity}]}/>
}
export function Action({title,onPress,outline=false,solid=false,disabled=false,icon,selected,label,expanded,radio=false,small=false,loading=false}:{/** Work in progress: the button spins and takes no second press. */loading?:boolean,small?:boolean,radio?:boolean,title:string,onPress:()=>void,outline?:boolean,solid?:boolean,disabled?:boolean,icon?:MaterialDesignIconsIconName,selected?:boolean,label?:string,expanded?:boolean}){
  const color=solid?'white':selected?c.brand:c.textPrimary
  return <Pressable accessibilityRole={selected===undefined?'button':radio?'radio':'checkbox'} accessibilityState={{disabled:disabled||loading,...(loading?{busy:true}:{}),checked:selected,expanded}}
    accessibilityLabel={label??title} disabled={disabled||loading} onPress={onPress} hitSlop={small?6:4}
    style={({pressed})=>[s.action,small&&{minHeight:36,paddingVertical:6,borderRadius:18},(outline||selected!==undefined)&&s.outline,solid?s.solid:selected?s.chosen:null,{opacity:disabled?0.44:pressed?0.75:1,transform:[{scale:pressed?0.96:1}]}]}>
    {selected!==undefined&&<Tint on={selected}/>}
    {selected&&<Icon name="check" color={color} size={18}/>}
    {loading&&<ActivityIndicator size="small" color={color}/>}
    {icon&&!selected&&!loading&&<Icon name={icon} color={color} size={selected===undefined?21:18}/>}
    {!!title&&<Text style={[s.label,{color,flexShrink:1},small&&{fontSize:13,textAlign:'center'}]}>{title}</Text>}
  </Pressable>
}
