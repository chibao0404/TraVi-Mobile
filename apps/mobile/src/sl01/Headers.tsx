import React from 'react'
import {Text,View} from 'react-native'
import {Action,c,s} from '../sl02/ui'
import {t} from './vi'

export function AppHeader({hero=false}:{hero?:boolean}){
  return <Text style={[s.title,{color:hero?c.canvas:c.brand}]}>TraVi</Text>
}

export function StackHeader({title,back,busy=false}:{title:string,back:()=>void,busy?:boolean}){
  return <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={back}/>
    <Text accessibilityRole="header" style={[s.title,{flex:1}]}>{title}</Text>
  </View>
}
