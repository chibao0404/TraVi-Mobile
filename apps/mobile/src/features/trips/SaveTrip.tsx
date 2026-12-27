import {Text,View} from 'react-native'
import {useRouter} from 'expo-router'
import {useEffect,useRef,useState} from 'react'
import {t} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import type {SavedTrip} from '../../domain/trip'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'

/** Keeps the itinerary of one answer. The server copies it, so only the answer is named here. */
export function SaveTrip({turnId}:{turnId:string}){
  const router=useRouter(),cache='trip.saved.'+turnId,live=useRef(true)
  const [state,set]=useState<'idle'|'busy'|'failed'>('idle'),[saved,keep]=useState(()=>session.privateCache.get(cache) as string|undefined)
  useEffect(()=>{live.current=true;return ()=>{live.current=false}},[])
  const show=(id:string)=>router.replace({pathname:'/trips/[id]',params:{id,from:'chat'}})
  async function save(){
    if(session.user?.kind!=='REGISTERED')return router.replace('/auth/login')
    set('busy')
    const {generation}=session
    try{
      const {id}=await session.request<SavedTrip>('trips','POST',{turnId})
      if(generation!==session.generation)return
      session.privateCache.set(cache,id);session.privateCache.delete('trips.list')
      if(live.current){keep(id);set('idle')}
    }catch{if(live.current)set('failed')}
  }
  return <View style={{gap:6}}>
    {saved?<Action solid icon="map-check-outline" title={t('trip.open')} onPress={()=>show(saved)}/>:
      <Action solid icon="bookmark-plus-outline" title={t(state==='busy'?'common.wait':'trip.save')} disabled={state==='busy'} onPress={()=>void save()}/>}
    <Text accessibilityLiveRegion="polite" style={state==='failed'?s.bad:s.note}>{t(saved?'trip.savedHint':state==='failed'?'trip.saveFailed':'trip.saveHint')}</Text>
  </View>
}
