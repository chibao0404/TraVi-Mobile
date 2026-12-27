import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Modal,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {useEffect,useRef,useState} from 'react'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {imageSource} from '../../../core/server'
import type {Room} from '../../../domain/catalog'
import {s} from '../../../shared/ui/styles'

const thumb=54,gap=8,edge=12
/** The photos over the whole screen, uncropped, with all of them small at the bottom.
 * The cross and the phone's Back button close it and give back the last photo seen. */
export function PhotoViewer({images,start,close}:{images:Room['images'],start:number,close:(page:number)=>void}){
  const {width,height}=useWindowDimensions(),{top,bottom}=useSafeAreaInsets()
  const [page,setPage]=useState(start),pager=useRef<ScrollView>(null),strip=useRef<ScrollView>(null),at=useRef(start)
  // The small photo of the one being read stays in the middle.
  const follow=(animated:boolean)=>strip.current?.scrollTo({x:Math.max(0,edge+at.current*(thumb+gap)+thumb/2-width/2),animated})
  // Opening and turning the phone both start from the photo being read.
  const place=()=>{pager.current?.scrollTo({x:at.current*width,animated:false});follow(false)}
  useEffect(place,[width])
  const turn=(i:number)=>{at.current=Math.max(0,Math.min(images.length-1,i));setPage(at.current);follow(true)}
  return <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={()=>close(at.current)}>
    <View accessibilityViewIsModal style={styles.back}>
      <ScrollView ref={pager} horizontal pagingEnabled scrollEnabled={images.length>1} showsHorizontalScrollIndicator={false}
        contentOffset={{x:start*width,y:0}} onLayout={place} onMomentumScrollEnd={e=>turn(Math.round(e.nativeEvent.contentOffset.x/width))}>
        {images.map((x,i)=><View key={x.id} style={{width,height}}>
          {/* Only the photo on screen and its neighbours are kept in memory. */}
          {Math.abs(i-page)<2&&<Image accessibilityLabel={x.alt} source={imageSource(x.id,x.version)} resizeMode="contain" style={s.fill}/>}
        </View>)}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng ảnh toàn màn hình" hitSlop={8} onPress={()=>close(at.current)}
        style={({pressed})=>[styles.close,{top:top+8,opacity:pressed?.6:1}]}>
        <Icon name="close" size={24} color="white"/>
      </Pressable>
      {images.length>1&&<View style={[styles.foot,{bottom:bottom+14}]}>
        <Text accessibilityLabel={'Ảnh '+(page+1)+' trên '+images.length} style={styles.count}>{page+1}/{images.length}</Text>
        <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} onLayout={()=>follow(false)} style={styles.strip} contentContainerStyle={styles.row}>
          {images.map((x,i)=><Pressable key={x.id} accessibilityRole="button" accessibilityLabel={'Chuyển đến ảnh '+(i+1)} accessibilityState={{selected:i===page}}
            onPress={()=>{pager.current?.scrollTo({x:i*width,animated:Math.abs(i-at.current)<2});turn(i)}} style={[styles.thumb,i===page?styles.current:{opacity:.55}]}>
            <Image source={imageSource(x.id,x.version)} style={s.fill}/>
          </Pressable>)}
        </ScrollView>
      </View>}
    </View>
  </Modal>
}
const styles=StyleSheet.create({
  back:{flex:1,backgroundColor:'black'},
  close:{position:'absolute',right:12,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,.18)'},
  foot:{position:'absolute',left:0,right:0,gap:10,alignItems:'center'},
  count:{paddingHorizontal:12,paddingVertical:5,borderRadius:12,overflow:'hidden',fontSize:13,fontWeight:'600',color:'white',backgroundColor:'rgba(255,255,255,.18)'},
  strip:{alignSelf:'stretch',flexGrow:0},
  // A short row sits in the middle of the screen.
  row:{gap,paddingHorizontal:edge,flexGrow:1,justifyContent:'center'},
  thumb:{width:thumb,height:thumb,borderRadius:10,overflow:'hidden',borderWidth:2,borderColor:'transparent'},
  current:{borderColor:'white'}
})
