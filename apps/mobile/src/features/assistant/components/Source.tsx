import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Pressable,Text,View} from 'react-native'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {frame,label,row} from './presentation.styles'

export function Source({title,detail,extra,choose,selected,confirmed}:{title:string,detail:string,extra?:string,choose:()=>void,selected:boolean,confirmed?:boolean}){
 return <Pressable accessibilityRole="radio" accessibilityState={{selected,checked:selected}}
   accessibilityLabel={title} accessibilityHint={[title,detail,extra].filter(Boolean).join('. ')}
   onPress={choose} style={({pressed})=>[frame,row,{minHeight:52,padding:14,backgroundColor:selected||pressed?c.brandTint:c.canvas,
    borderColor:selected?c.brand:c.divider}]}>
   <Icon name={selected?'check-circle-outline':'radiobox-blank'} size={23} color={selected?c.brand:c.textSecondary}/>
   <View style={{flex:1,gap:4}}><Text style={label}>{title}</Text>
    <Text style={[s.note,confirmed&&{color:c.success}]}>{detail}</Text>
    {!!extra&&<Text style={s.note}>{extra}</Text>}
   </View>
 </Pressable>
}
