import {MaterialDesignIcons as Icon,type MaterialDesignIconsIconName} from '@react-native-vector-icons/material-design-icons'
import {BackHandler,Image,Linking,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native'
import {type ReactNode,useEffect} from 'react'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {localDate,t} from '../../core/i18n/vi'
import {imageSource} from '../../core/server'
import {calendarUrl,itemCare,itemFacts,itemTitle,itemWhy,mapUrl,placeCost,routeUrl,type TripItem,type TripPlace,tripWarning,weekday} from '../../domain/trip'
import {Action} from '../../shared/ui/Action'
import {StackHeader} from '../../shared/ui/Headers'
import {Rise,Slide} from '../../shared/ui/Rise'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'
import {turnBack} from '../../shared/ui/turn'
import {CostLines} from './CostLines'
import {type TripModel,useTrip} from './useTrip'

const link=(url:string)=>void Linking.openURL(url).catch(()=>{})
const icons:Record<TripItem['kind'],MaterialDesignIconsIconName>={CHECK_IN:'login',CHECK_OUT:'logout',ATTRACTION:'map-marker-outline',MEAL:'silverware-fork-knife'}
export function TripPage({id,back}:{id:string,back:()=>void}){
  const model=useTrip(id,back),{trip,draft,day,busy,note,picking}=model,inset=useSafeAreaInsets()
  function leave(){if(busy)return;turnBack();if(picking)model.pick(false);else if(draft)model.cancel();else back()}
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{leave();return true});return ()=>sub.remove()})
  const message=!!note&&<Text accessibilityLiveRegion="polite" style={['trip.updated','trip.calendarOpened'].includes(note)?styles.good:s.bad}>{t(note)}</Text>
  const plan=trip?.plan,today=plan?.days[day],route=today&&routeUrl(today)
  return <View style={{flex:1,backgroundColor:c.canvas,paddingTop:inset.top,paddingBottom:inset.bottom}}>
    <Slide on={picking?'pick':draft?'edit':'view'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <StackHeader title={picking?t('trip.add'):draft?t('trip.edit'):trip?.title??t('trip.one')} back={leave} busy={busy}/>
      {!trip||!plan?<>{message||<Text style={s.note}>{t('common.wait')}</Text>}{!!note&&note!=='trip.gone'&&<Action outline icon="refresh" title={t('common.retry')} onPress={()=>void model.load()}/>}</>:picking?
        <Picker model={model} message={message}/>:<>
        {draft?<TextInput accessibilityLabel={t('trip.name')} value={draft.title} maxLength={80} onChangeText={model.rename} style={[s.input,{color:c.textPrimary}]}/>:
          <Text style={s.note}>{plan.label} · {localDate(plan.checkIn).slice(0,5)} → {localDate(plan.checkOut)} · {plan.guests} khách</Text>}
        {!draft&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          <Action solid icon="calendar-plus" title={t('trip.calendar')} disabled={busy} onPress={()=>void model.calendar()}/>
          <Action outline icon="pencil-outline" title={t('trip.edit')} disabled={busy} onPress={model.edit}/>
        </View>}
        {message}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
          {plan.days.map((d,n)=><Action key={d.date} radio title={'Ngày '+(n+1)+' · '+localDate(d.date).slice(0,5)} selected={n===day} onPress={()=>model.openDay(n)}/>)}
        </ScrollView>
        <Rise on={day+String(!!draft)} gap={10}>
          <Text accessibilityRole="header" style={s.name}>{weekday(today!.date)}{today!.rainProbabilityPct===null?'':' · Mưa '+today!.rainProbabilityPct+'%'}</Text>
          {draft?<Editor model={model}/>:<>
            {today!.items.map((item,k)=><Step key={k} item={item} date={today!.date} hotel={plan.lodging?.hotelName} last={k===today!.items.length-1}/>)}
            {route&&<Action outline icon="directions" title={t('trip.route')} onPress={()=>link(route)}/>}
          </>}
        </Rise>
        {draft?<View style={{gap:8}}><Text style={s.note}>{t('trip.editHint')}</Text>
          <Action solid title={t(busy?'common.wait':'trip.done')} disabled={busy} onPress={()=>void model.save()}/><Action title={t('trip.cancel')} disabled={busy} onPress={model.cancel}/></View>:<>
          <View style={s.panel}><Text style={s.label}>Chi phí ước tính</Text>
            <CostLines costs={plan.costs}/>
            {plan.costs.unknownPrices>0&&<Text style={s.note}>Chưa tính {plan.costs.unknownPrices} nơi chưa rõ giá.</Text>}
            {plan.warnings.map(w=>tripWarning(w,plan)&&<Text key={w} style={s.note}>{tripWarning(w,plan)}</Text>)}
          </View>
          <Text style={s.note}>{t('trip.disclaimer')}</Text>
          {model.removing?<View style={s.panel}><Text style={s.label}>{t('trip.confirmDelete')}</Text><View style={{flexDirection:'row',gap:8}}>
            <Action outline title={t('trip.keep')} disabled={busy} onPress={()=>model.confirm(false)}/><Action title={t('trip.delete')} icon="trash-can-outline" disabled={busy} onPress={()=>void model.remove()}/></View></View>:
            <Action title={t('trip.delete')} icon="trash-can-outline" disabled={busy} onPress={()=>model.confirm(true)}/>}
        </>}
      </>}
    </ScrollView></Slide>
  </View>
}
function Photo({place,kind}:{place:TripPlace|null,kind:TripItem['kind']}){
  const photo=place?.images[0]
  return photo?<Image accessibilityLabel={photo.alt} source={imageSource(photo.id)} style={styles.photo}/>:
    <View style={[styles.photo,styles.blank]}><Icon name={icons[kind]} size={19} color={c.brand}/></View>
}
function Tool({icon,label,onPress,disabled=false}:{icon:MaterialDesignIconsIconName,label:string,onPress:()=>void,disabled?:boolean}){
  return <Pressable hitSlop={6} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.tool,{opacity:disabled?.3:pressed?.6:1}]}><Icon name={icon} size={19} color={c.brand}/></Pressable>
}
/** One step on the day's line: time, place and what can be opened outside the app. */
function Step({item,date,hotel,last}:{item:TripItem,date:string,hotel?:string,last:boolean}){
  const {place}=item,name=itemTitle(item,hotel),facts=itemFacts(item),why=itemWhy(item),care=itemCare(item)
  return <View style={{flexDirection:'row',gap:8}}>
    <View style={{width:42,alignItems:'center'}}><Text style={styles.time}>{item.start}</Text>{!last&&<View style={styles.line}/>}</View>
    <View style={[styles.card,{flex:1}]}><Photo place={place} kind={item.kind}/>
      <View style={{flex:1,gap:2}}><Text style={s.label}>{name}</Text><Text style={styles.small}>{item.start}–{item.end}{facts?' · '+facts:''}</Text>
        {!!why&&<Text style={[styles.small,{color:c.success}]}>{why}</Text>}{!!care&&<Text style={[styles.small,item.notes.includes('CLOSED_THEN')&&{color:c.danger}]}>{care}</Text>}
        <View style={{flexDirection:'row',marginLeft:-8}}>{place&&<Tool icon="map-outline" label={'Mở bản đồ '+place.name} onPress={()=>link(mapUrl(place))}/>}
          <Tool icon="calendar-plus" label={'Thêm '+name+' vào Google Calendar'} onPress={()=>link(calendarUrl(date,item,hotel))}/></View>
      </View></View>
  </View>
}
function Editor({model}:{model:TripModel}){
  const {draft,day,busy}=model,list=draft!.order[day],days=draft!.order.length
  return <>
    {!list.length&&<Text style={s.note}>{t('trip.emptyDay')}</Text>}
    {list.map((id,k)=>{
      const place=model.place(id)
      return place&&<View key={id} style={styles.card}><Photo place={place} kind="ATTRACTION"/><View style={{flex:1}}><Text style={s.label}>{place.name}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',marginLeft:-8}}>
          <Tool icon="arrow-up" label={'Đưa '+place.name+' lên trước'} disabled={busy||!k} onPress={()=>model.move(k,-1)}/>
          <Tool icon="arrow-down" label={'Đưa '+place.name+' ra sau'} disabled={busy||k===list.length-1} onPress={()=>model.move(k,1)}/>
          {day>0&&<Tool icon="calendar-arrow-left" label={'Chuyển '+place.name+' sang ngày '+day} disabled={busy} onPress={()=>model.send(k,day-1)}/>}
          {day<days-1&&<Tool icon="calendar-arrow-right" label={'Chuyển '+place.name+' sang ngày '+(day+2)} disabled={busy} onPress={()=>model.send(k,day+1)}/>}
          <Tool icon="trash-can-outline" label={'Bỏ '+place.name} disabled={busy} onPress={()=>model.drop(k)}/>
        </View></View></View>
    })}
    <Action outline icon="plus" title={t('trip.add')} disabled={busy} onPress={()=>model.pick(true)}/>
  </>
}
function Picker({model,message}:{model:TripModel,message:ReactNode}){
  const {choices,draft,day}=model,taken=new Set(draft!.order.flat())
  // A restaurant may come back on another day, a sight only once.
  const left=choices?.filter(x=>x.kind==='MEAL'?!draft!.order[day].includes(x.place.id):!taken.has(x.place.id))
  return <>{message}{!left?!message&&<Text style={s.note}>{t('common.wait')}</Text>:(['ATTRACTION','MEAL'] as const).map(kind=>{
    const rows=left.filter(x=>x.kind===kind)
    return !!rows.length&&<View key={kind} style={{gap:8}}><Text accessibilityRole="header" style={s.name}>{t('trip.'+kind)}</Text>
      {rows.map(x=><Pressable key={x.place.id} accessibilityRole="button" accessibilityLabel={'Thêm '+x.place.name} onPress={()=>model.add(x)} style={({pressed})=>[styles.card,{alignItems:'center'},pressed&&{opacity:.7}]}>
        <Photo place={x.place} kind={kind}/><View style={{flex:1,gap:2}}><Text style={s.label}>{x.place.name}</Text>{!!placeCost(x.place)&&<Text style={styles.small}>{placeCost(x.place)}</Text>}</View>
        <Icon name="plus-circle-outline" size={20} color={c.brand}/></Pressable>)}</View>
  })}</>
}
const styles=StyleSheet.create({
  page:{padding:12,paddingTop:14,paddingBottom:32,gap:10},good:{fontSize:13,color:c.success,fontWeight:'600'},
  card:{flexDirection:'row',gap:8,borderWidth:1,borderColor:c.divider,borderRadius:18,padding:8,backgroundColor:c.canvas},
  photo:{width:52,height:52,borderRadius:12},blank:{alignItems:'center',justifyContent:'center',backgroundColor:c.brandTint},
  time:{fontSize:13,fontWeight:'700',color:c.brand,fontVariant:['tabular-nums']},line:{flex:1,width:2,marginTop:6,borderRadius:1,backgroundColor:c.divider},
  small:{fontSize:13,lineHeight:18,color:c.textSecondary},tool:{width:36,height:36,alignItems:'center',justifyContent:'center'}
})
