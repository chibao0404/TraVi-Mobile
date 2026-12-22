import React from 'react'
import {Text,View} from 'react-native'
import {Action,c,s} from '../sl02/ui'
import {t} from './vi'

export function AppHeader({account,busy}:{account:()=>void,busy:boolean}){
  return <View style={[s.row,{justifyContent:'space-between',paddingRight:__DEV__?54:0,flexWrap:'wrap'}]}>
    <Text style={[s.title,{color:c.brand}]}>TraVi</Text>
    <Action title={t('nav.account')} icon="account-outline" disabled={busy} onPress={account}/>
  </View>
}

export function StackHeader({title,back,busy=false}:{title:string,back:()=>void,busy?:boolean}){
  return <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingRight:__DEV__?32:0}}>
    <Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={back}/>
    <Text accessibilityRole="header" style={[s.title,{flex:1}]}>{title}</Text>
  </View>
}
