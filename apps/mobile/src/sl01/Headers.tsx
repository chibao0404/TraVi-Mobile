import React from 'react'
import {Pressable,Text,View} from 'react-native'
import {Action,c,s} from '../sl02/ui'
import {t} from './vi'

import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'

export function AppHeader({hero=false}:{hero?:boolean}){
  return <Text style={[s.title,{color:hero?c.canvas:c.brand}]}>TraVi</Text>
}

const tabs=[
  ['home','magnify'],['chat','chat-outline'],['notifications','bell-outline'],['account','account-outline']
] as const
export type Tab=typeof tabs[number][0]
export function BottomNavigation({active,busy,select}:{active:Tab,busy:boolean,select:(tab:Tab)=>void}){
  return <View style={{flexDirection:'row',borderTopWidth:1,borderColor:c.divider}}>
    {tabs.map(([tab,icon])=>{
      const selected=active===tab,color=selected?c.brand:c.textSecondary
      return <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={t('nav.'+tab)}
        accessibilityState={{selected,disabled:busy}} disabled={busy} onPress={()=>select(tab)}
        style={({pressed})=>({flex:1,alignItems:'center',minHeight:64,paddingVertical:6,gap:2,backgroundColor:pressed?c.surfaceSubtle:c.canvas})}>
        <View style={{width:56,height:30,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:selected?c.brandTint:c.canvas}}>
          <Icon name={icon} size={23} color={color}/>
        </View>
        <Text style={{textAlign:'center',fontSize:12,fontWeight:selected?'700':'500',color}}>{t('nav.'+tab)}</Text>
      </Pressable>
    })}
  </View>
}

export function StackHeader({title,back,busy=false}:{title:string,back:()=>void,busy?:boolean}){
  return <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={back}/>
    <Text accessibilityRole="header" style={[s.title,{flex:1}]}>{title}</Text>
  </View>
}
