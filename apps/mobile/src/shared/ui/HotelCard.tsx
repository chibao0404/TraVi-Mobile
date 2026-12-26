import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Pressable,StyleSheet,Text,View} from 'react-native'
import type {ReactNode} from 'react'
import {vnd} from '../../core/i18n/vi'
import type {Room} from '../../domain/catalog'
import {Photo} from './RoomPhoto'
import {c} from './tokens'

export type HotelCardProps={room:Pick<Room,'id'|'images'>,name:string,place:string,nightlyVnd:number,oldVnd?:number,label:string,open:()=>void,
  /** A fixed width makes the upright card. Without it the photo sits on the left of a full-width card. */
  width?:number,badge?:string,chip?:string,disabled?:boolean,dim?:boolean,
  /** Not on sale yet: the price is hidden and the card lies flat, below the ones that can be opened. */
  upcoming?:boolean,children?:ReactNode}
/** The hotel card of the home page lists. */
export function HotelCard({room,name,place,nightlyVnd,oldVnd,label,open,width,badge,chip,disabled=false,dim,upcoming=false,children}:HotelCardProps){
  const flat=width===undefined
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={open}
    style={({pressed})=>[styles.card,flat?styles.flat:{width},upcoming&&styles.sunk,{opacity:pressed?.85:dim?.55:1,transform:[{scale:pressed?.98:upcoming?.96:1}]}]}>
    <View style={flat&&styles.side}>
      <View style={upcoming&&{opacity:.5}}><Photo room={room}/></View>
      {!!badge&&<Text style={[styles.badge,upcoming&&{backgroundColor:c.textSecondary}]}>{badge}</Text>}
    </View>
    <View style={[styles.body,flat&&{flex:1}]}>
      {!!chip&&<Text numberOfLines={flat?2:1} style={styles.chip}>{chip}</Text>}
      <Text numberOfLines={flat?2:1} style={styles.name}>{name}</Text>
      <View style={styles.place}>
        <Icon name="map-marker" size={16} color={c.textSecondary}/>
        <Text numberOfLines={1} style={styles.placeText}>{place}</Text>
      </View>
      {oldVnd!==undefined&&<Text style={styles.old}>{vnd(oldVnd)}</Text>}
      <Text style={styles.unit}>Từ <Text style={[styles.price,upcoming&&{color:c.textSecondary}]}>{upcoming?'xxx.000 ₫':vnd(nightlyVnd)}</Text>/đêm</Text>
      {children}
    </View>
  </Pressable>
}
const styles=StyleSheet.create({
  card:{padding:10,gap:10,borderRadius:22,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas,shadowColor:'#000',shadowOpacity:.07,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:2},
  sunk:{backgroundColor:c.surfaceSubtle,elevation:0,shadowOpacity:0},
  flat:{flexDirection:'row',alignItems:'center'},
  side:{width:'42%'},
  body:{gap:4,paddingHorizontal:2},
  badge:{position:'absolute',top:8,left:8,minWidth:28,paddingHorizontal:8,paddingVertical:3,borderRadius:10,overflow:'hidden',textAlign:'center',fontSize:14,fontWeight:'700',color:'white',backgroundColor:c.brand},
  chip:{alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:3,borderRadius:8,overflow:'hidden',fontSize:13,lineHeight:18,fontWeight:'600',color:c.brand,backgroundColor:c.brandTint},
  name:{fontSize:16,lineHeight:22,fontWeight:'700',color:c.textPrimary},
  place:{flexDirection:'row',alignItems:'center',gap:3},
  placeText:{flex:1,fontSize:14,lineHeight:20,color:c.textSecondary},
  old:{fontSize:13,color:c.textSecondary,textDecorationLine:'line-through'},
  unit:{fontSize:13,lineHeight:22,color:c.textSecondary},
  price:{fontSize:17,fontWeight:'700',color:c.brand}
})
