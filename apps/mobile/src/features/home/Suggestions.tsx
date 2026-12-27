import {ActivityIndicator,StyleSheet,Text,useWindowDimensions,View} from 'react-native'
import {memo,useEffect,useRef,useState} from 'react'
import {vnd} from '../../core/i18n/vi'
import type {HomePage} from '../../data/feeds.api'
import type {HomeItem} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {HotelCard} from '../../shared/ui/HotelCard'
import {labels} from '../../shared/ui/labels'
import {scrollSpot,watchScroll} from '../../shared/ui/scroll-watch'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

/** Why this hotel is here. Empty when there is nothing personal to say. */
export function reason({reasons,matched:all,location,highlights=[]}:HomeItem){
  if(reasons.includes('SAVED'))return 'Bạn đã lưu nơi này'
  // What the hotel itself offers says more than a habit that fits nearly every hotel, such as Wi-Fi.
  if(highlights.length>2)return ''
  const matched=all.filter(k=>k!=='wifi')
  if(matched.length)return 'Có '+labels(matched.slice(0,2)).toLowerCase()
  if(reasons.includes('BUDGET'))return 'Vừa ngân sách của bạn'
  if(reasons.includes('LOCATION'))return 'Vì bạn quan tâm '+location.label
  return ''
}
type Open=(item:HomeItem)=>void
const gap=9
/** One page from the server. It is drawn again only when its hotels change. */
const Block=memo(function Block({items,width,open}:{items:HomeItem[],width?:number,open:Open}){
  return <View style={styles.grid}>{items.map(item=>{
    const chip=reason(item)
    return <HotelCard key={item.room.id} room={item.room} cover={item.cover} name={item.hotelName} place={item.location.label} nightlyVnd={item.nightlyFromVnd} chip={chip||undefined} highlights={item.highlights?.slice(0,3)}
      width={width} open={()=>open(item)} label={[item.hotelName,item.location.label,'Từ '+vnd(item.nightlyFromVnd)+'/đêm',chip,...item.highlights?.slice(0,3)??[]].filter(Boolean).join(', ')}/>
  })}</View>
})
/** Grey cards in the shape of the next ones. */
const Waiting=({width}:{width?:number})=><View accessibilityLiveRegion="polite" accessibilityLabel="Đang tải thêm khách sạn" style={{gap}}>
  <View style={styles.grid}>{[0,1].map(i=><View key={i} style={[styles.ghost,{width:width??'100%'}]}>
    <View style={styles.photo}/><View style={[styles.line,{width:'80%'}]}/><View style={[styles.line,{width:'50%'}]}/>
  </View>)}</View>
  <View style={styles.wait}><ActivityIndicator color={c.brand}/><Text style={s.note}>Đang tải thêm khách sạn…</Text></View>
</View>

// Screens kept ready around the visible one, and how early the next page is asked for.
const around=1.5,ahead=2
/** Heights and range of the last visit, so Back finds the same place without drawing every page. */
let kept:{width:number,heights:number[],range:[number,number]}={width:0,heights:[],range:[0,1]}
/** Hotels without an end, two in a row. The list is the last thing on the page: its distance from the bottom says what is visible.
 * Pages far from the screen are replaced by an empty box of the same height, so their photos leave the memory. */
export function Suggestions({pages,inset,open,more,loading,failed,next}:{pages:HomePage[],inset:number,open:Open,more:boolean,loading:boolean,failed:boolean,next:(again?:boolean)=>void}){
  const {width:screen,fontScale}=useWindowDimensions(),width=fontScale>1.3?undefined:Math.floor((screen-inset*2-gap)/2)
  if(kept.width!==screen*fontScale)kept={width:screen*fontScale,heights:[],range:[0,1]}
  const heights=useRef(kept.heights),foot=useRef(0),[range,setRange]=useState(kept.range)
  const latest=useRef({next,count:pages.length});latest.current={next,count:pages.length}
  const look=()=>{
    const {y,view,content}=scrollSpot(),{next,count}=latest.current
    if(!view||!content)return
    if(content-y-view<view*ahead)next()
    // Until every page has been measured once, nothing is hidden.
    const known=heights.current.slice(0,count)
    if(known.length<count||known.some(h=>!h))return
    const total=known.reduce((n,h)=>n+h+gap,0)
    let top=content-foot.current-total,first=count-1,last=0
    known.forEach((h,i)=>{
      if(top+h>y-view*around&&top<y+view*(1+around)){first=Math.min(first,i);last=Math.max(last,i)}
      top+=h+gap
    })
    if(first>last)first=last=y<content/2?0:count-1
    setRange(old=>old[0]===first&&old[1]===last?old:kept.range=[first,last])
  }
  useEffect(()=>watchScroll(look),[])
  // A page that arrived while the guest was already at the end does not cause a scroll event.
  useEffect(()=>{const frame=requestAnimationFrame(look);return ()=>cancelAnimationFrame(frame)},[pages.length,loading])
  return <View style={{gap}}>
    {pages.map((page,i)=>{
      const height=heights.current[i],shown=!height||i>=range[0]&&i<=range[1]
      return <View key={i} style={!shown&&{height}} onLayout={e=>{if(shown){heights.current[i]=e.nativeEvent.layout.height}}}>
        {shown&&<Block items={page.items} width={width} open={open}/>}
      </View>
    })}
    {/* What lies below the pages: this footer and the space kept for the tab bar. */}
    <View onLayout={e=>{foot.current=e.nativeEvent.layout.height+tabSpace}}>
      {failed?<Action outline icon="refresh" title="Tải tiếp khách sạn" onPress={()=>next(true)}/>:
        more||loading?<Waiting width={width}/>:<Text style={[s.note,{textAlign:'center',paddingVertical:8}]}>Bạn đã xem hết khách sạn.</Text>}
    </View>
  </View>
}
const tabSpace=100
const styles=StyleSheet.create({
  grid:{flexDirection:'row',flexWrap:'wrap',gap},
  ghost:{padding:8,gap:8,borderRadius:22,borderWidth:1,borderColor:c.divider,backgroundColor:c.canvas},
  photo:{width:'100%',aspectRatio:16/9,borderRadius:18,backgroundColor:c.surfaceSubtle},
  line:{height:12,borderRadius:6,backgroundColor:c.surfaceSubtle},
  wait:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8,paddingVertical:6}
})
