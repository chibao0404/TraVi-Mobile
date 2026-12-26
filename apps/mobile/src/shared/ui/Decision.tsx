import {ScrollView,Text,View} from 'react-native'
import React from 'react'
import {Action} from './Action'
import {SlideSheet} from './SlideSheet'
import {s} from './styles'

export function Decision({title,close,children,busy=false,footer}:{footer?:React.ReactNode,title:string,close:()=>void,children:React.ReactNode,busy?:boolean}){
  return <SlideSheet busy={busy} close={close}>{leave=>{
    const back=<Action title="Quay lại" disabled={busy} onPress={()=>leave(close)}/>
    return <>
      <ScrollView keyboardShouldPersistTaps="handled" style={{flexShrink:1}} contentContainerStyle={{paddingHorizontal:4,paddingVertical:12,gap:12}}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {children}
        {!footer&&back}
      </ScrollView>
      {footer&&<View style={{paddingVertical:6,gap:4}}>{footer}{back}</View>}
    </>
  }}</SlideSheet>
}
