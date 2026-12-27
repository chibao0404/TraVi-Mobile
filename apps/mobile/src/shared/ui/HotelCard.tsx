import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Pressable,StyleSheet,Text,View} from 'react-native'
import type {ReactNode} from 'react'
import {vnd} from '../../core/i18n/vi'
import {imageSource} from '../../core/server'
import type {Room} from '../../domain/catalog'
import {facilityIcon} from './facility-icon'
import {Photo} from './RoomPhoto'
import {c} from './tokens'

export type HotelCardProps={room:Pick<Room,'id'|'images'>,
  /** The building. A room photo is shown without it. */
  cover?:{id:string,version:number,alt:string}|null,name:string,place:string,nightlyVnd:number,oldVnd?:number,label:string,open:()=>void,
  /** A fixed width makes the upright card. Without it the photo sits on the left of a full-width card. */
  width?:number,badge?:string,chip?:string,/** What makes the hotel stand out, one short line each. */highlights?:string[],disabled?:boolean,dim?:boolean,
  /** Not on sale yet: the price is hidden and the card lies flat, below the ones that can be opened. */
  upcoming?:boolean,children?:ReactNode}
/** The hotel card of the home page lists. */
export function HotelCard({room,cover,name,place,nightlyVnd,oldVnd,label,open,width,badge,chip,highlights,disabled=false,dim,upcoming=false,children}:HotelCardProps){
  const flat=width===undefined
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={open}
    style={({pressed})=>[styles.card,flat?styles.flat:{width},upcoming&&styles.sunk,{opacity:pressed?.85:dim?.55:1,transform:[{scale:pressed?.98:upcoming?.96:1}]}]}>
    <View style={flat&&styles.side}>
      <View style={upcoming&&{opacity:.5}}>{cover?<Image accessibilityLabel={cover.alt} source={imageSource(cover.id,cover.version)} style={styles.cover}/>:<Photo room={room}/>}</View>
      {!!badge&&<Text style={[styles.badge,upcoming&&{backgroundColor:c.textSecondary}]}>{badge}</Text>}
    </View>
    <View style={[styles.body,flat&&{flex:1}]}>
      {!!chip&&<Text numberOfLines={flat?2:1} style={styles.chip}>{chip}</Text>}
      <Text numberOfLines={flat?2:1} style={styles.name}>{name}</Text>
      <View style={styles.place}>
        <Icon name="map-marker" size={16} color={c.textSecondary}/>
        <Text numberOfLines={1} style={styles.placeText}>{place}</Text>
      </View>
      {highlights?.map(text=><View key={text} style={styles.place}><Icon name={facilityIcon(text)} size={14} color={c.brand}/><Text numberOfLines={1} style={styles.fact}>{text}</Text></View>)}
      {oldVnd!==undefined&&<Text style={styles.old}>{vnd(oldVnd)}</Text>}
      <Text numberOfLines={1} adjustsFontSizeToFit={!flat} minimumFontScale={.8} style={styles.unit}>Từ <Text style={[styles.price,upcoming&&{color:c.textSecondary}]}>{upcoming?'xxx.000 ₫':vnd(nightlyVnd)}</Text>/đêm</Text>
      {children}
    </View>
  </Pressable>
}
const styles=StyleSheet.create({
  card:{padding:8,gap:8,borderRadius:22,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas,shadowColor:'#000',shadowOpacity:.07,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:2},
  sunk:{backgroundColor:c.surfaceSubtle,elevation:0,shadowOpacity:0},
  flat:{flexDirection:'row',alignItems:'center'},
  side:{width:'42%'},
  cover:{width:'100%',aspectRatio:16/9,borderRadius:18},
  body:{gap:4,paddingHorizontal:2},
  badge:{position:'absolute',top:8,left:8,minWidth:28,paddingHorizontal:8,paddingVertical:3,borderRadius:10,overflow:'hidden',textAlign:'center',fontSize:13,fontWeight:'700',color:'white',backgroundColor:c.brand},
  chip:{alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:3,borderRadius:8,overflow:'hidden',fontSize:12,lineHeight:16,fontWeight:'600',color:c.brand,backgroundColor:c.brandTint},
  name:{fontSize:14,lineHeight:19,fontWeight:'700',color:c.textPrimary},
  place:{flexDirection:'row',alignItems:'center',gap:3},
  placeText:{flex:1,fontSize:13,lineHeight:18,color:c.textSecondary},
  fact:{flex:1,fontSize:12.5,lineHeight:17,color:c.textPrimary},
  old:{fontSize:12,color:c.textSecondary,textDecorationLine:'line-through'},
  unit:{fontSize:12,lineHeight:19,color:c.textSecondary},
  price:{fontSize:15,fontWeight:'700',color:c.brand}
})
