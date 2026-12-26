import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Animated,Pressable,StyleSheet,Text} from 'react-native'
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
export function Action({title,onPress,outline=false,solid=false,disabled=false,icon,selected,label,expanded,radio=false}:{radio?:boolean,title:string,onPress:()=>void,outline?:boolean,solid?:boolean,disabled?:boolean,icon?:MaterialDesignIconsIconName,selected?:boolean,label?:string,expanded?:boolean}){
  const color=solid?'white':selected?c.brand:c.textPrimary
  return <Pressable accessibilityRole={selected===undefined?'button':radio?'radio':'checkbox'} accessibilityState={{disabled,checked:selected,expanded}}
    accessibilityLabel={label??title} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.action,(outline||selected!==undefined)&&s.outline,solid?s.solid:selected?s.chosen:null,{opacity:disabled?0.44:pressed?0.75:1,transform:[{scale:pressed?0.96:1}]}]}>
    {selected!==undefined&&<Tint on={selected}/>}
    {selected&&<Icon name="check" color={color} size={18}/>}
    {icon&&!selected&&<Icon name={icon} color={color} size={selected===undefined?21:18}/>}
    {!!title&&<Text style={[s.label,{color,flexShrink:1}]}>{title}</Text>}
  </Pressable>
}
