import {BackHandler,Image,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native'
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {useEffect} from 'react'
import {t} from '../../core/i18n/vi'
import {imageSource} from '../../core/server'
import {maxCities} from '../../domain/profile'
import {Action} from '../../shared/ui/Action'
import {attr,attrIcon} from '../../shared/ui/labels'
import {Rise,Slide} from '../../shared/ui/Rise'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {turnBack} from '../../shared/ui/turn'
import {steps,useOnboarding} from './useOnboarding'

const errors:Record<string,string>={name:'onboarding.needName',phone:'onboarding.badPhone',cities:'onboarding.maxCities',save:'onboarding.notSaved',stale:'onboarding.stale'}
/** Asked once after sign-up and opened again from the account page. `leave` closes it without saving. */
export function Onboarding({done,leave}:{done:()=>void,leave:()=>void}){
  const model=useOnboarding(done),{busy,cities,draft,edit,error,step}=model,inset=useSafeAreaInsets()
  function back(){turnBack();if(!model.back())leave()}
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!busy)back();return true});return ()=>sub.remove()})
  const editing=!!model.profile?.version
  return <View style={{flex:1,backgroundColor:c.canvas,paddingTop:inset.top,paddingBottom:inset.bottom}}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}>
      <View style={styles.top}>
        {step>0||editing?<Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={back}/>:<View style={{width:40}}/>}
        <View accessible accessibilityRole="progressbar" accessibilityLabel={'Bước '+(step+1)+' trên '+steps} style={styles.bars}>
          {Array.from({length:steps},(_,i)=><View key={i} style={[styles.bar,i<=step&&{backgroundColor:c.brand}]}/>)}
        </View>
        {!editing?<Action title={t('onboarding.later')} disabled={busy} onPress={leave}/>:<View style={{width:40}}/>}
      </View>
      {error==='load'?<View style={styles.body}><Text accessibilityRole="alert" style={s.bad}>{t('onboarding.offline')}</Text><Action outline icon="refresh" title={t('common.retry')} onPress={model.retry}/></View>:
      !model.profile?<View style={styles.body}><Text accessibilityLiveRegion="polite" style={s.note}>{t('common.wait')}</Text></View>:<>
        <Slide on={'step'+step}><ScrollView key={step} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}><Rise gap={16}>
          <View style={{gap:6}}><Text accessibilityRole="header" style={s.title}>{t('onboarding.title'+step)}</Text><Text style={s.note}>{t('onboarding.note'+step)}</Text></View>
          {step===0&&<>
            <Field label={t('onboarding.name')} value={draft.name} max={60} change={name=>edit({name})} complete="name"/>
            <Field label={t('onboarding.phone')} value={draft.phone} max={18} change={phone=>edit({phone})} phone complete="tel"/>
          </>}
          {step===1&&<View style={styles.grid}>{cities.map(x=>{
            const on=draft.cityIds.includes(x.id)
            return <Pressable key={x.id} accessibilityRole="checkbox" accessibilityLabel={x.label} accessibilityState={{checked:on}} onPress={()=>model.city(x.id)}
              style={({pressed})=>[styles.city,on&&{borderColor:c.brand},{transform:[{scale:pressed?.97:1}]}]}>
              {x.coverImageId&&<Image source={imageSource(x.coverImageId)} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>}
              <View style={styles.shade}/>
              {on&&<View style={styles.check}><Icon name="check" size={18} color="white"/></View>}
              <Text style={styles.cityName}>{x.label}</Text>
            </Pressable>
          })}</View>}
          {step===2&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{Object.keys(attr).map(k=><Action key={k} title={attr[k]} icon={attrIcon[k]} selected={draft.attributes.includes(k)} onPress={()=>model.attribute(k)}/>)}</View>}
        </Rise></ScrollView></Slide>
        <View style={styles.end}>
          {!!errors[error]&&<Text accessibilityRole="alert" style={s.bad}>{t(errors[error])}</Text>}
          {step===1&&!errors[error]&&<Text style={s.note}>Đã chọn {draft.cityIds.length}/{maxCities}</Text>}
          <Action solid title={t(busy?'common.wait':step<steps-1?'onboarding.next':'onboarding.done')} disabled={busy} onPress={()=>void model.next()}/>
        </View>
      </>}
    </KeyboardAvoidingView>
  </View>
}
function Field({label,value,change,max,phone=false,complete}:{label:string,value:string,change:(v:string)=>void,max:number,phone?:boolean,complete:'name'|'tel'}){
  return <View style={{gap:7}}><Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={change} maxLength={max} keyboardType={phone?'phone-pad':'default'} autoCapitalize={phone?'none':'words'} autoComplete={complete}
      style={[s.input,{color:c.textPrimary}]}/></View>
}
const styles=StyleSheet.create({
  top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:4,minHeight:44},
  bars:{flex:1,flexDirection:'row',gap:6},bar:{flex:1,height:4,borderRadius:2,backgroundColor:c.divider},
  body:{paddingHorizontal:16,paddingTop:9,paddingBottom:24,gap:12},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  city:{flexBasis:'46%',flexGrow:1,height:88,borderRadius:18,overflow:'hidden',borderWidth:3,borderColor:'transparent',justifyContent:'flex-end',backgroundColor:c.textSecondary},
  shade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(0,0,0,.38)'},
  cityName:{padding:8,fontSize:14,fontWeight:'700',color:'white'},
  check:{position:'absolute',top:8,right:8,width:26,height:26,borderRadius:13,alignItems:'center',justifyContent:'center',backgroundColor:c.brand},
  end:{paddingHorizontal:16,paddingTop:8,paddingBottom:12,gap:8,borderTopWidth:1,borderColor:c.divider}
})
