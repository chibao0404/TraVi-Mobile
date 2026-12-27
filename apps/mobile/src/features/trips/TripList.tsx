import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Image,Pressable,StyleSheet,Text,View} from 'react-native'
import {useRouter} from 'expo-router'
import {useEffect,useState} from 'react'
import {localDate,t} from '../../core/i18n/vi'
import {imageSource} from '../../core/server'
import {session} from '../../core/session/native'
import type {TripRow} from '../../domain/trip'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

const cache='trips.list'
/** Saved itineraries at the top of the trips tab. Without any it points to the assistant. */
export function TripList(){
  const router=useRouter(),[rows,set]=useState(()=>session.privateCache.get(cache) as TripRow[]|undefined),[failed,fail]=useState(false),[attempt,retry]=useState(0)
  useEffect(()=>{
    let live=true
    const {generation}=session
    fail(false)
    void session.request<{items:TripRow[]}>('trips').then(({items})=>{
      if(generation===session.generation)session.privateCache.set(cache,items)
      if(live)set(items)
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[attempt])
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={s.name}>{t('trip.list')}</Text>
    {!rows&&failed?<Action outline icon="refresh" title={t('common.retry')} onPress={()=>retry(n=>n+1)}/>:rows&&!rows.length?
      <View style={s.panel}><Text style={s.note}>{t('trip.none')}</Text><Action outline icon="creation-outline" title={t('trip.ask')} onPress={()=>router.replace('/(tabs)/assistant')}/></View>:
      rows?.map(row=><Pressable key={row.id} accessibilityRole="button" accessibilityLabel={'Mở lịch trình '+row.title} onPress={()=>router.replace({pathname:'/trips/[id]',params:{id:row.id,from:'trips'}})}
        style={({pressed})=>[s.panel,styles.row,pressed&&{transform:[{scale:.98}]}]}>
        {row.coverImageId?<Image source={imageSource(row.coverImageId)} style={styles.photo}/>:<View style={[styles.photo,styles.blank]}><Icon name="map-outline" size={20} color={c.brand}/></View>}
        <View style={{flex:1,gap:2}}><Text style={s.label}>{row.title}</Text>
          <Text style={s.note}>{localDate(row.checkIn).slice(0,5)} → {localDate(row.checkOut)} · {row.guests} khách</Text><Text style={s.note}>{row.places} điểm đến</Text></View>
        <Icon name="chevron-right" size={19} color={c.textSecondary}/>
      </Pressable>)}
  </View>
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:9},photo:{width:58,height:58,borderRadius:14},
  blank:{alignItems:'center',justifyContent:'center',backgroundColor:c.brandTint}})
