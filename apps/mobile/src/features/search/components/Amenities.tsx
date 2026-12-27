import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {StyleSheet,Text,View} from 'react-native'
import {bedKinds,bedText} from '../../../domain/beds'
import type {Room} from '../../../domain/catalog'
import {attr,attrIcon} from '../../../shared/ui/labels'
import {c} from '../../../shared/ui/tokens'

/** What the rooms really have. Several rooms show every amenity that at least one of them has. */
export function Amenities({rooms}:{rooms:Pick<Room,'attributes'|'beds'|'capacity'>[]}){
  if(!rooms.length)return null
  // The exact beds say more than "giường đôi", so they replace it.
  const kinds=bedKinds(rooms),beds=rooms.length===1?bedText(rooms[0]):kinds.length?'Giường '+kinds.map(k=>k.replace('giường ','')).join(', '):''
  const has=Object.keys(attr).filter(k=>!(beds&&k.endsWith('_bed'))&&rooms.some(r=>r.attributes.some(a=>a.attribute===k&&a.value===true)))
  // The limit belongs to one room, never to the whole hotel.
  const sizes=rooms.map(r=>r.capacity),least=Math.min(...sizes),most=Math.max(...sizes)
  const items:[MaterialDesignIconsIconName,string][]=[['account-multiple-outline','Phòng tối đa '+(least<most?least+'–':'')+most+' khách'],...(beds?[['bed-double-outline',beds]] as [MaterialDesignIconsIconName,string][]:[]),...has.map(k=>[attrIcon[k],attr[k]] as [MaterialDesignIconsIconName,string])]
  return <View style={styles.grid}>
    {items.map(([icon,text])=><View key={text} accessible accessibilityLabel={text} style={styles.item}>
      <Icon name={icon} size={19} color={c.brand}/><Text style={styles.text}>{text}</Text>
    </View>)}
  </View>
}
const styles=StyleSheet.create({
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  item:{flexDirection:'row',alignItems:'center',gap:8,flexBasis:'46%',flexGrow:1,paddingHorizontal:9,paddingVertical:8,borderRadius:14,backgroundColor:c.surfaceSubtle},
  text:{flexShrink:1,fontSize:13,lineHeight:18,fontWeight:'500',color:c.textPrimary}
})
