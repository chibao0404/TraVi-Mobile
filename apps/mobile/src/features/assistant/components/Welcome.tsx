import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {c} from '../../../shared/ui/tokens'

const suggestions:[MaterialDesignIconsIconName,string][]=[['map-outline','Lên lịch trình 3 ngày 2 đêm'],['magnify','Tìm phòng phù hợp ngân sách'],['tune-variant','Ưu tiên phòng có bàn làm việc'],['weather-rainy','Xem thời tiết kỳ lưu trú']]
export function Welcome({fill,booked}:{fill:(q:string)=>void,booked:boolean}){
 const wide=useWindowDimensions().fontScale>1.2
 return <View style={{gap:10}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Icon name="creation-outline" size={22} color={c.brand}/>
   <Text accessibilityRole="header" style={{flex:1,fontSize:18,lineHeight:25,fontWeight:'700',color:c.textPrimary}}>{booked?'Anh muốn xem thông tin nào?':'Hôm nay anh muốn nghỉ ở đâu?'}</Text></View>
  <Text style={{color:c.textSecondary,fontSize:14,lineHeight:20}}>{booked?'Em xem được trạng thái đặt phòng và thời tiết theo ngày đã đặt.':'Em giúp tìm phòng, lên lịch trình và xem thời tiết.'}</Text>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
   {suggestions.filter((_,i)=>!booked||i===3).map(([icon,q])=><Pressable key={q} accessibilityRole="button" accessibilityLabel={q} accessibilityHint="Điền câu hỏi, nhấn Gửi để tiếp tục" onPress={()=>fill(q)}
     style={({pressed})=>[styles.tile,{flexBasis:wide||booked?'100%':'46%',backgroundColor:pressed?c.brandTint:c.surfaceSubtle}]}>
     <Icon name={icon} color={c.brand} size={20}/><Text style={{flex:1,fontSize:14,lineHeight:19,fontWeight:'500',color:c.textPrimary}}>{q}</Text>
   </Pressable>)}
  </View>
 </View>
}
const styles=StyleSheet.create({tile:{flexGrow:1,flexDirection:'row',alignItems:'center',gap:8,minHeight:52,paddingHorizontal:10,paddingVertical:6,borderRadius:14}})
