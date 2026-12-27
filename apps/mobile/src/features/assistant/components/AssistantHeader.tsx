import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Pressable,Text,View} from 'react-native'
import {session} from '../../../core/session/native'
import {SearchFacts} from '../../../shared/search-form/SearchFacts'
import {Action} from '../../../shared/ui/Action'
import {AppHeader} from '../../../shared/ui/Headers'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {useKeyboard} from '../../../shared/ui/useKeyboard'
import {meta} from '../criteria-text'
import type {AssistantModel} from '../hooks/useAssistant'

export function AssistantHeader({chat}:{chat:AssistantModel}){
 const keyboard=useKeyboard()
 const {bind,bookingLabel,choose,ctx,feedback,open,run,turns,x}=chat
 const title=ctx?.scope.bookingId?bookingLabel||'Đặt phòng · Chỉ xem':session.origin?.label??'Nhu cầu đang tìm'
 const own=!ctx?.scope.bookingId&&!ctx?.scope.stayId&&!session.origin
 return <View style={{gap:6}}>
   <AppHeader title="Trợ lý">{!!turns.length&&<Action title="" icon="delete-outline" label="Xóa lịch sử" onPress={()=>open('erase')}/>}</AppHeader>
   {feedback}
   <Pressable accessibilityRole="button" accessibilityLabel="Đổi ngữ cảnh" hitSlop={6} accessibilityHint={[title,meta(x)].join('. ')} onPress={()=>void run(choose)}
     style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:6,minHeight:34,opacity:pressed?.6:1})}>
     <View style={{flexShrink:1}}>
       <Text style={s.label}>{title}</Text>
       {!!ctx?.scope.bookingId&&<Text style={s.note}>Theo ngày đã đặt · Chỉ xem</Text>}
     </View>
     <Icon name="chevron-down" color={c.textSecondary} size={19}/>
   </Pressable>
   {!keyboard&&<SearchFacts value={x??{}} open={own?kind=>{bind(undefined);open(kind)}:undefined}/>}
 </View>
}
