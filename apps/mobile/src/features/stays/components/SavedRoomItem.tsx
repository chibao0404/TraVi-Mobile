import {Image,Text,View} from 'react-native'
import {imageSource} from '../../../core/server'
import type {SavedRoom} from '../../../core/session/session'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

export function SavedRoomItem({id,room}:{id:string,room:SavedRoom|string}){
  const data=typeof room==='string'?{name:room,hotel:'',imageId:''}:room
  return <View style={{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:8}}>
    <View style={{width:68,height:68,borderRadius:12,overflow:'hidden',backgroundColor:c.surfaceSubtle,justifyContent:'center'}}>
      {data.imageId?<Image accessible={false} source={imageSource(data.imageId)} style={s.fill}/>:<Text accessibilityLabel="Chưa có ảnh" style={{textAlign:'center'}}>—</Text>}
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
