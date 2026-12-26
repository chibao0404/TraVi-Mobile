import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {c} from './tokens'

export type Fact={icon:MaterialDesignIconsIconName,title:string,text:string,filled:boolean,label?:string,edit?:()=>void}
/** Two cards per row, one fact each. A card with an editor opens it. The others are read only. */
export function FactCards({items}:{items:Fact[]}){
  const {fontScale,width}=useWindowDimensions(),wide=fontScale>1.2||width<340
  return <View style={styles.grid}>
    {items.map(({icon,title,text,filled,label,edit})=><Pressable key={title} accessibilityRole={edit?'button':'text'} disabled={!edit} onPress={edit}
      accessibilityLabel={label??(edit?'Sửa '+title.toLowerCase():title)} accessibilityValue={{text}}
      style={({pressed})=>[styles.card,{flexBasis:wide?'100%':'46%'},pressed&&{backgroundColor:c.brandTint,borderColor:c.brand}]}>
      <Icon name={icon} size={22} color={filled?c.brand:c.textSecondary}/>
      <View style={{flex:1}}>
        <Text style={styles.title}>{title}</Text>
        <Text numberOfLines={wide?2:1} style={[styles.value,!filled&&{color:c.textSecondary,fontWeight:'400'}]}>{text}</Text>
      </View>
    </Pressable>)}
  </View>
}
const styles=StyleSheet.create({
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  card:{flexGrow:1,flexDirection:'row',alignItems:'center',gap:10,minHeight:56,paddingHorizontal:12,paddingVertical:8,borderRadius:16,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas},
  title:{fontSize:13,lineHeight:18,color:c.textSecondary},
  value:{fontSize:15,lineHeight:21,fontWeight:'600',color:c.textPrimary}
})
