import React from 'react'
import {Modal,ScrollView,Text,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {session} from '../sl01/native'
import {Action,c,s,dates} from '../sl02/ui'
import {vnd} from '../sl01/vi'
import type {Criteria} from '../sl01/session'

export function formOf(x:Criteria){
  return {locationId:x.locationId,checkIn:x.checkIn??'',checkOut:x.checkOut??'',guests:String(x.guests??''),
    budgetTotalVnd:String(x.budgetTotalVnd??''),filters:{mandatory:x.mandatory,preferences:x.preferences,sort:x.sort}}
}
export function ScopeLabel({separate,stay}:{separate:()=>void,stay?:()=>void}){
  const origin=session.origin
  if(!origin)return null
  return <View style={[s.panel,{backgroundColor:c.surfaceSubtle,gap:4}]}>
    <Text style={s.label}>{origin.update?'Tìm riêng · Chưa cập nhật kỳ':'Đang tìm theo kỳ'} · {origin.label}</Text>
    {origin.update&&<Text style={s.note}>Chọn Lưu để xác nhận các phương án thay thế. Đặt phòng lúc này sẽ không liên kết với kỳ.</Text>}
    <View style={s.row}>
      {stay&&<Action title="Về kỳ lưu trú" icon="chevron-left" onPress={stay}/>}
      <Action outline title="Tìm riêng" onPress={separate}/>
    </View>
  </View>
}
export function Decision({title,close,children,busy=false,footer}:{footer?:React.ReactNode,title:string,close:()=>void,children:React.ReactNode,busy?:boolean}){
  return <Modal visible transparent onRequestClose={()=>{if(!busy)close()}}>
    <SafeAreaView style={{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,0.44)'}}>
      <View accessibilityViewIsModal style={{backgroundColor:c.canvas,borderTopLeftRadius:24,borderTopRightRadius:24,maxHeight:'90%'}}>
        <ScrollView style={{flexShrink:1}} contentContainerStyle={{padding:20,gap:12}}>
          <Text accessibilityRole="header" style={s.title}>{title}</Text>
          {children}
          {!footer&&<Action title="Quay lại" disabled={busy} onPress={close}/>}
        </ScrollView>
        {footer&&<View style={{paddingHorizontal:16,paddingVertical:6,gap:4}}>{footer}<Action title="Quay lại" disabled={busy} onPress={close}/></View>}
      </View>
    </SafeAreaView>
  </Modal>
}
export function ActiveBooking({criteria,add,view,close}:{criteria:Criteria,add:()=>void,view?:()=>void,close:()=>void}){
  return <Decision title="Kỳ lưu trú này đã có đặt phòng" close={close}>
    <Text style={s.note}>Đặt thêm bằng nhu cầu riêng. Đặt phòng hiện tại và theo dõi của kỳ vẫn giữ nguyên.</Text>
    <Text style={s.label}>{dates(criteria.checkIn!,criteria.checkOut!)} · {criteria.guests} khách</Text>
    <Text style={s.note}>{criteria.budgetTotalVnd===null?'Chưa giới hạn ngân sách':vnd(criteria.budgetTotalVnd)+' toàn kỳ'}</Text>
    <Action solid title="Đặt thêm phòng" onPress={add}/>
    {view&&<Action outline title="Xem đặt phòng hiện tại" onPress={view}/>}
  </Decision>
}
