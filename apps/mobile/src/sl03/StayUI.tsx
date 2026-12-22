import React from 'react'
import {Image,Modal,Pressable,ScrollView,Text,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {Action,c,photos,s} from '../sl02/ui'
import type {SavedRoom} from '../sl01/session'

export function SavedRoomItem({id,room}:{id:string,room:SavedRoom|string}){
  const data=typeof room==='string'?{name:room,hotel:'',imageId:''}:room
  const photo=data.imageId?photos[data.imageId]:undefined
  return <View style={{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:8}}>
    <View style={{width:68,height:68,borderRadius:12,overflow:'hidden',backgroundColor:c.surfaceSubtle,justifyContent:'center'}}>
      {photo?.room===id?<Image accessible={false} source={photo.source} style={s.fill}/>:<Text accessibilityLabel="Chưa có ảnh" style={{textAlign:'center'}}>—</Text>}
    </View>
    <View style={{flex:1,gap:4}}>
      <Text style={s.label}>{data.name}</Text>
      <Text style={s.note}>{data.hotel||'Chưa có tên khách sạn'}</Text>
    </View>
  </View>
}

export function Recheck(){
  return <View style={{gap:6}}>
    <Text style={[s.label,{alignSelf:'flex-start',backgroundColor:c.warningTint,color:c.warning,padding:8,borderRadius:10}]}>Cần kiểm tra lại</Text>
    <Text style={s.note}>Ngày ở hoặc ngân sách đã thay đổi. Tìm lại để kiểm tra giá và tình trạng từng phòng.</Text>
  </View>
}

type Props={title:string,children:React.ReactNode,error?:string,busy:boolean,cancel:()=>void,confirm:()=>void,action:string,keep:string}
export function ConfirmDialog({title,children,error,busy,cancel,confirm,action,keep}:Props){
  return <Modal transparent visible onRequestClose={()=>{if(!busy)cancel()}}>
    <SafeAreaView style={{flex:1,justifyContent:'center',backgroundColor:'rgba(0,0,0,0.48)',padding:20}}>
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
