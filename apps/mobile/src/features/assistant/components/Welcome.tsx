import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {c} from '../../../shared/ui/tokens'

const suggestions:[MaterialDesignIconsIconName,string][]=[['map-outline','Lên lịch trình 3 ngày 2 đêm'],['magnify','Tìm phòng phù hợp ngân sách'],['tune-variant','Ưu tiên phòng có bàn làm việc'],['weather-rainy','Xem thời tiết kỳ lưu trú']]
const forBooking:typeof suggestions=[['calendar-check-outline','Xem trạng thái đặt phòng'],suggestions[3],['clock-outline','Xin nhận phòng sớm lúc 10 giờ'],['cash-refund','Đơn này hủy có được hoàn tiền không?'],['face-agent','Cho mình gặp nhân viên khách sạn']]
export function Welcome({fill,booked}:{fill:(q:string)=>void,booked:boolean}){
 const wide=useWindowDimensions().fontScale>1.2
 return <View style={{gap:8}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Icon name="creation-outline" size={19} color={c.brand}/>
   <Text accessibilityRole="header" style={{flex:1,fontSize:16,lineHeight:21,fontWeight:'700',color:c.textPrimary}}>{booked?'Anh muốn xem thông tin nào?':'Hôm nay anh muốn nghỉ ở đâu?'}</Text></View>
  <Text style={{color:c.textSecondary,fontSize:13,lineHeight:18}}>{booked?'Em xem trạng thái, gợi ý theo thời tiết kỳ ở, trả lời chính sách hủy và soạn yêu cầu gửi khách sạn.':'Em giúp tìm phòng, lên lịch trình và xem thời tiết.'}</Text>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
   {(booked?forBooking:suggestions).map(([icon,q])=><Pressable key={q} accessibilityRole="button" accessibilityLabel={q} accessibilityHint="Điền câu hỏi, nhấn Gửi để tiếp tục" onPress={()=>fill(q)}
     style={({pressed})=>[styles.tile,{flexBasis:wide||booked?'100%':'46%',backgroundColor:pressed?c.brandTint:c.surfaceSubtle}]}>
     <Icon name={icon} color={c.brand} size={18}/><Text style={{flex:1,fontSize:13,lineHeight:17,fontWeight:'500',color:c.textPrimary}}>{q}</Text>
   </Pressable>)}
  </View>
 </View>
}
const styles=StyleSheet.create({tile:{flexGrow:1,flexDirection:'row',alignItems:'center',gap:8,minHeight:42,paddingHorizontal:8,paddingVertical:6,borderRadius:14}})
