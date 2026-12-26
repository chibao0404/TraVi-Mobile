import React,{useEffect,useRef,useState} from 'react'
import {AccessibilityInfo,Animated,Pressable,ScrollView,StyleSheet,Text,View,Image} from 'react-native'
import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import type {Room} from './model'
import {localDate} from '../sl01/vi'
import {demoPhotos} from './demoPhotos'
export const {theme:c,geometry:g,typography:font,motionMs}=require('../../../../packages/design-tokens/Design_Tokens.v1.2.json')
export const photos:Record<string,{room:string,source:number}>={
 'c5380bea-ef54-50f3-9180-3ceee1303349':{room:'eba17cc8-d7f3-5907-9851-51972117b504',source:require('../../../../packages/design-tokens/assets/IMG-A-01.png')},
 'ae727205-9d44-56fa-8daf-38a768133b0d':{room:'e7b89a42-fd0d-5928-9399-a2fd10bb238d',source:require('../../../../packages/design-tokens/assets/IMG-B-01.png')},
 'd5241822-18fd-5019-b481-9b02bcec4b40':{room:'6ceedc22-a196-53c0-85f0-79df620fd0c5',source:require('../../../../packages/design-tokens/assets/IMG-C-01.png')},
 'b369d9b0-aa2f-5a76-ac3d-2ca8d7c0963e':{room:'2fe5ca9a-3562-52bc-b95a-6ab1f3b9dc91',source:require('../../../../packages/design-tokens/assets/IMG-D-01.png')},
 ...demoPhotos
}
export const hero=Object.values(photos)[0].source
export const attr:Record<string,string>={desk:'Bàn làm việc',wifi:'Wi-Fi',double_bed:'Giường đôi',single_bed:'Giường đơn',large_window:'Cửa sổ lớn',wood_material:'Chất liệu gỗ',minimalist_style:'Tối giản'}
export const labels=(keys:string[])=>keys.map(k=>attr[k]).join(', ')
export const dates=(a:string,b:string)=>[a,b].map(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)?localDate(x):'—').join(' → ')
export function catalogImage(room:Room){
  return room.images.find(i=>i.roomId===room.id&&photos[i.id]?.room===room.id)
}
export function Photo({room}:{room:Room}){
  const image=catalogImage(room)
  return image?<View style={s.photo}><Image accessibilityLabel={image.alt} source={photos[image.id].source} style={s.fill}/></View>:<Text>Chưa có ảnh</Text>
}
// Detail pages swipe through every bundled photo. One photo keeps the plain layout.
export function Gallery({room}:{room:Room}){
  const [width,setWidth]=useState(0),[page,setPage]=useState(0)
  const images=room.images.filter(i=>i.roomId===room.id&&photos[i.id]?.room===room.id)
  useEffect(()=>setPage(0),[room.id])
  if(images.length<2)return <Photo room={room}/>
  return <View style={s.photo} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
    <ScrollView key={room.id} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={e=>{if(width)setPage(Math.round(e.nativeEvent.contentOffset.x/width))}}>
      {images.map(i=><Image key={i.id} accessibilityLabel={i.alt} source={photos[i.id].source} style={[s.fill,{width}]}/>)}
    </ScrollView>
    <Text accessibilityLabel={'Ảnh '+(page+1)+' trên '+images.length} style={s.count}>{page+1}/{images.length}</Text>
  </View>
}
export function Motion({children,ms}:{children:React.ReactNode,ms:number}){
  const opacity=useRef(new Animated.Value(1)).current
  useEffect(()=>{
    let live=true
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{
      if(live&&!reduced){
        opacity.setValue(0.45)
        Animated.timing(opacity,{toValue:1,duration:ms,useNativeDriver:true}).start()
      }
    }).catch(()=>{})
    return ()=>{live=false;opacity.stopAnimation()}
  },[ms])
  return <Animated.View style={{gap:12,opacity}}>{children}</Animated.View>
}
export function Action({title,onPress,outline=false,solid=false,disabled=false,icon,selected,label,expanded}:{title:string,onPress:()=>void,outline?:boolean,solid?:boolean,disabled?:boolean,icon?:MaterialDesignIconsIconName,selected?:boolean,label?:string,expanded?:boolean}){
  const color=solid?'white':selected?c.brand:c.textPrimary
  return <Pressable accessibilityRole={selected===undefined?'button':'checkbox'} accessibilityState={{disabled,checked:selected,expanded}}
    accessibilityLabel={label??title} disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.action,(outline||selected!==undefined)&&s.outline,solid?s.solid:selected?s.tint:null,{opacity:disabled?0.44:pressed?0.65:1}]}>
    {selected&&<Icon name="check" color={color} size={18}/>}
    {icon&&<Icon name={icon} color={color} size={21}/>}
    {!!title&&<Text style={[s.label,{color,flexShrink:1}]}>{title}</Text>}
  </Pressable>
}
export const s=StyleSheet.create({
  action:{minWidth:48,minHeight:48,paddingHorizontal:12,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,borderRadius:14},
  outline:{borderWidth:1,borderColor:c.controlBorder,borderRadius:24},
  solid:{backgroundColor:c.brand},tint:{backgroundColor:c.brandTint,borderColor:c.brand},
  fill:{width:'100%',height:'100%',resizeMode:'cover'},
  photo:{width:'100%',aspectRatio:1.55,overflow:'hidden',borderRadius:20,backgroundColor:c.surfaceSubtle},
  count:{position:'absolute',top:12,right:12,paddingHorizontal:10,paddingVertical:4,borderRadius:12,overflow:'hidden',fontSize:13,fontWeight:'600',color:c.canvas,backgroundColor:'rgba(34,34,34,0.6)'},
  row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,justifyContent:'space-between'},
  title:{fontSize:font.screenTitle.size,fontWeight:'700',color:c.textPrimary,letterSpacing:-.6},
  label:{fontSize:16,fontWeight:'600',color:c.textPrimary},
  name:{fontSize:font.roomTitle.size,fontWeight:'700',color:c.textPrimary},
  price:{fontSize:22,fontWeight:'700',color:c.textPrimary},
  note:{fontSize:15,lineHeight:22,color:c.textSecondary},
  bad:{color:c.danger,fontWeight:'600',fontSize:15},
  panel:{backgroundColor:c.canvas,borderWidth:1,borderColor:c.divider,borderRadius:22,padding:14,gap:6},
  line:{borderBottomWidth:1,borderColor:c.divider,paddingVertical:6},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:14,padding:12,minHeight:48,fontSize:16},
  dock:{paddingHorizontal:16,paddingVertical:8,borderTopWidth:1,borderColor:c.divider,backgroundColor:c.canvas,gap:4}
})
