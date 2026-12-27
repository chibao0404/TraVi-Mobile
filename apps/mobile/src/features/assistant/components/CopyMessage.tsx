import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {NativeModules,Pressable,Text,View} from 'react-native'
import {useEffect,useState} from 'react'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

export function CopyMessage({value,valid}:{value:string,valid:()=>boolean}){
 const [feedback,show]=useState('')
 useEffect(()=>{if(!feedback)return;const timer=setTimeout(()=>show(''),2000);return ()=>clearTimeout(timer)},[feedback])
 return <Pressable accessibilityRole="button" accessibilityLabel="Sao chép" hitSlop={10} style={{alignSelf:'flex-end',minWidth:32,alignItems:'center',minHeight:28,justifyContent:'center'}}
   onPress={async()=>{
     if(!valid())return
     try{
       const clipboard=NativeModules.Clipboard
       await clipboard.setString(value)
       if(valid())show((await clipboard.getString())===value?'Đã sao chép':'Không thể sao chép')
     }catch{if(valid())show('Không thể sao chép')}
   }}>
   <View style={{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}}>
     <Icon name="content-copy" size={18} color={c.brand}/>{!!feedback&&<Text accessibilityLiveRegion="polite" style={s.note}>{feedback}</Text>}
   </View>
 </Pressable>
}
