import {SafeAreaView} from 'react-native-safe-area-context'
import {Modal,Pressable,ScrollView,Text,View} from 'react-native'
import React from 'react'
import {Action} from './Action'
import {Outside} from './SlideSheet'
import {s} from './styles'
import {c} from './tokens'

type Props={title:string,children:React.ReactNode,error?:string,busy:boolean,cancel:()=>void,confirm:()=>void,action:string,keep:string}
export function ConfirmDialog({title,children,error,busy,cancel,confirm,action,keep}:Props){
  return <Modal transparent visible onRequestClose={()=>{if(!busy)cancel()}}>
    <SafeAreaView style={{flex:1,justifyContent:'center',backgroundColor:'rgba(0,0,0,0.48)',padding:20}}>
      <Outside busy={busy} close={cancel}/>
      <View testID="confirm-dialog" accessibilityViewIsModal style={[s.panel,{maxHeight:'95%',maxWidth:460,width:'100%',alignSelf:'center'}]}>
        <ScrollView contentContainerStyle={{gap:14,padding:4}}>
          <Text accessibilityRole="header" style={s.title}>{title}</Text>
          {children}
          {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.bad}>{error}</Text>}
          <Action outline title={keep} disabled={busy} onPress={cancel}/>
          <Pressable accessibilityRole="button" accessibilityState={{disabled:busy,busy}} disabled={busy}
            style={({pressed})=>[s.action,{backgroundColor:c.danger,opacity:pressed||busy?0.7:1}]} onPress={confirm}>
            <Text style={[s.label,{color:c.canvas,flexShrink:1}]}>{busy?'Đang xử lý…':action}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </SafeAreaView>
  </Modal>
}
