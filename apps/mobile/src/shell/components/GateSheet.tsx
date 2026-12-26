import {ScrollView,Text,View} from 'react-native'
import {t} from '../../core/i18n/vi'
import {SlideSheet} from '../../shared/ui/SlideSheet'
import {styles} from '../shell.styles'
import type {ShellModel} from '../useShell'
import {shellButton} from './shell-button'
import {StatusNote} from './StatusNote'

export function GateSheet({model}:{model:ShellModel}){
  const {busy,close,dialog,message,open,reason,selectedNames}=model
  const button=shellButton(busy)
  return dialog==='gate'?<SlideSheet close={close}>{leave=>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.end}>{button('common.close',()=>leave(close))}</View>
          <Text accessibilityRole="header" style={styles.title}>{t('auth.gate')}</Text>
          {message==='auth.expired'&&<StatusNote model={model}/>}
          <Text style={styles.label}>{t(reason)}</Text>
          <Text style={styles.note}>{t('auth.reason')}</Text>
          {!!selectedNames&&<Text style={styles.label}>{selectedNames}</Text>}
          {button('auth.login',()=>open('login'),true)}
          {button('auth.continue',()=>leave(close))}
        </ScrollView>
  }</SlideSheet>:null
}
