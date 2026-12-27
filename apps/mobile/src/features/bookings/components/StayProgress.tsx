import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {StyleSheet,Text,View} from 'react-native'
import {type Phase,type Progress,steps} from '../../../domain/stay-progress'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'

const icons:Record<Phase,MaterialDesignIconsIconName>={WAITING:'clock-outline',UPCOMING:'calendar-clock-outline',ARRIVAL:'key-outline',STAYING:'bed-outline',DEPARTURE:'bag-suitcase-outline',ENDED:'check-circle-outline'}
/** Where the booking is between booked and ended. The bar also moves inside a step, with real time. */
export function StayProgress({value:{phase,title,note,done},compact=false}:{value:Progress,compact?:boolean}){
  // The last step is reached only at the end, so rounding never fills it early.
  const reached=Math.floor(done*3+1e-9)
  return <View style={[styles.box,phase==='ENDED'&&{backgroundColor:c.surfaceSubtle}]}>
    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      <Icon name={icons[phase]} size={20} color={phase==='ENDED'?c.success:c.brand}/>
      <Text accessibilityLiveRegion="polite" style={[s.label,{flex:1}]}>{title}</Text>
    </View>
    {!compact&&<Text style={s.note}>{note}</Text>}
    <View accessible accessibilityRole="progressbar" accessibilityLabel={'Tiến trình: '+steps[reached]} accessibilityValue={{min:0,max:100,now:Math.round(done*100)}} style={{gap:5}}>
      <View style={styles.line}>
        <View style={styles.track}><View style={[styles.fill,{width:`${done*100}%`}]}/></View>
        {steps.map((name,i)=><View key={name} style={[styles.dot,i<=reached&&styles.on]}>{i<=reached&&<Icon name="check" size={11} color="white"/>}</View>)}
      </View>
      {/* The middle names are twice as wide, which puts them right under their dots. */}
      <View style={styles.names}>{steps.map((name,i)=><Text key={name} numberOfLines={1} maxFontSizeMultiplier={1.2}
        style={[styles.name,i%3?{flex:2,textAlign:'center'}:{textAlign:i?'right':'left'},i===reached&&{color:c.brand,fontWeight:'700'}]}>{name}</Text>)}</View>
    </View>
  </View>
}
const size=18
const styles=StyleSheet.create({
  box:{gap:8,padding:12,borderRadius:16,backgroundColor:c.brandTint},
  line:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',height:size},
  track:{position:'absolute',left:size/2,right:size/2,height:4,borderRadius:2,overflow:'hidden',backgroundColor:c.divider},
  fill:{height:4,backgroundColor:c.brand},
  dot:{width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:c.divider,backgroundColor:c.canvas},
  on:{borderColor:c.brand,backgroundColor:c.brand},
  names:{flexDirection:'row'},
  name:{flex:1,fontSize:11.5,lineHeight:16,color:c.textSecondary}
})
