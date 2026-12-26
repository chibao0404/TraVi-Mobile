import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native'
import {useEffect,useRef,useState} from 'react'
import {imageSource} from '../../../core/server'
import type {Room} from '../../../domain/catalog'
import {useCover} from '../../../shared/ui/Cover'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

type Picture=Room['images'][number]
/** Edge-to-edge photos with the back button on top. The small photos jump to the large one. */
export function Hero({images,inset,back}:{images:Picture[],inset:number,back:()=>void}){
  const top=useCover()
  const [width,setWidth]=useState(0),[page,setPage]=useState(0),pager=useRef<ScrollView>(null),first=images[0]?.id
  useEffect(()=>{setPage(0);pager.current?.scrollTo({x:0,animated:false})},[first])
  const show=(i:number)=>{setPage(i);pager.current?.scrollTo({x:i*width,animated:true})}
  return <View style={[styles.hero,{marginHorizontal:-inset,marginTop:-inset-top,height:300+top}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
    {images.length?<ScrollView ref={pager} horizontal pagingEnabled scrollEnabled={images.length>1} showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={e=>{if(width)setPage(Math.round(e.nativeEvent.contentOffset.x/width))}}>
      {images.map(i=><Image key={i.id} accessibilityLabel={i.alt} source={imageSource(i.id,i.version)} style={[s.fill,{width:width||'100%'}]}/>)}
    </ScrollView>:<Text style={styles.none}>Chưa có ảnh</Text>}
    <View pointerEvents="none" style={[styles.shade,{height:top}]}/>
    <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6} onPress={back} style={({pressed})=>[styles.back,{top:top+4,opacity:pressed?.7:1}]}>
      <Icon name="arrow-left" size={24} color={c.textPrimary}/>
    </Pressable>
    {images.length>1&&<View style={styles.strip}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
        {images.map((x,i)=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={'Xem ảnh '+(i+1)+' trên '+images.length} accessibilityState={{selected:i===page}} onPress={()=>show(i)}
          style={[styles.thumb,i===page&&{borderColor:c.brand}]}><Image source={imageSource(x.id,x.version)} style={s.fill}/></Pressable>)}
      </ScrollView>
    </View>}
  </View>
}
const styles=StyleSheet.create({
  hero:{backgroundColor:c.surfaceSubtle},
  none:{margin:24,marginTop:90,color:c.textSecondary},
  back:{position:'absolute',left:6,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:c.canvas,elevation:3},
  shade:{position:'absolute',top:0,left:0,right:0,backgroundColor:'rgba(0,0,0,.35)'},
  strip:{position:'absolute',bottom:36,alignSelf:'center',maxWidth:'88%',padding:5,borderRadius:14,backgroundColor:'rgba(255,255,255,.88)'},
  thumb:{width:50,height:50,borderRadius:10,overflow:'hidden',borderWidth:2,borderColor:'transparent'}
})
