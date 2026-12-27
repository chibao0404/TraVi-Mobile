import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Animated,Easing,Text,View} from 'react-native'
import {useEffect,useRef,useState} from 'react'
import {calmMotion} from '../../../shared/ui/Rise'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {stages,type Turn} from '../turn'

const order=Object.keys(stages),step=450,shortest=1200
/** The steps the server reported, one at a time. A very quick answer waits a moment, so the steps can be read.
 * An answer that was already there when the chat opened is never held back. */
export function useThinking(row:Turn){
  const working=row.state==='PROCESSING',began=useRef(working?Date.now():0),seen=useRef(0),[at,move]=useState(0),[,tick]=useState(0)
  if(working)seen.current=Math.max(seen.current,order.indexOf(row.stage))
  // An answer with rooms went through every step on the server, even the ones too quick for the app to ask about.
  else if(row.state==='COMPLETED'&&began.current&&(row.response?.trip||row.response?.roomCards?.length||row.response?.sponsored?.length))seen.current=order.length-1
  const target=seen.current,left=began.current+shortest-Date.now()
  const waiting=row.state==='COMPLETED'&&began.current>0&&!calmMotion()&&(at<target||left>0)
  useEffect(()=>{
    if(at>=target)return
    const timer=setTimeout(()=>move(at+1),step)
    return ()=>clearTimeout(timer)
  },[at,target])
  useEffect(()=>{
    if(!waiting||left<=0)return
    const timer=setTimeout(()=>tick(n=>n+1),left+5)
    return ()=>clearTimeout(timer)
  },[waiting])
  return {thinking:working||waiting,at:calmMotion()?target:at}
}
function Dot({order:n}:{order:number}){
  const glow=useRef(new Animated.Value(calmMotion()?1:.25)).current
  useEffect(()=>{
    if(calmMotion())return
    const beat=(toValue:number)=>Animated.timing(glow,{toValue,duration:360,easing:Easing.inOut(Easing.quad),useNativeDriver:true})
    const motion=Animated.loop(Animated.sequence([Animated.delay(n*150),beat(1),beat(.25),Animated.delay((2-n)*150)]))
    motion.start()
    return ()=>motion.stop()
  },[])
  return <Animated.View style={{width:6,height:6,borderRadius:3,backgroundColor:c.brand,opacity:glow,transform:[{scale:glow.interpolate({inputRange:[0,1],outputRange:[.7,1.15]})}]}}/>
}
export function Thinking({at}:{at:number}){
  return <View style={{gap:6,flex:1}}>
    {order.slice(at>0?1:0,at+1).map((key,i,list)=>{
      const now=i===list.length-1
      return <View key={key} style={{flexDirection:'row',alignItems:'center',gap:8}}>
        {now?<View style={{width:26,flexDirection:'row',justifyContent:'space-between'}}><Dot order={0}/><Dot order={1}/><Dot order={2}/></View>:
          <View style={{width:26,alignItems:'center'}}><Icon name="check" size={16} color={c.success}/></View>}
        <Text accessibilityLiveRegion={now?'polite':'none'} style={[s.note,now&&{color:c.textPrimary,fontWeight:'600'}]}>{stages[key]}</Text>
      </View>
    })}
  </View>
}
