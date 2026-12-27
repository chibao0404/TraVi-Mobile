import React from 'react'
import {useLocalSearchParams,useRouter} from 'expo-router'
import {WeatherScreen} from '../src/features/weather/WeatherScreen'
import {draft} from '../src/domain/criteria'
import {BackHandler} from 'react-native'
import {turnBack} from '../src/shared/ui/turn'

// Public links carry no private object ID. Detail entries present the same screen
// modally to keep their live list, comparison state and scroll position mounted.
export default function WeatherRoute(){
  const query=useLocalSearchParams()
  const router=useRouter()
  React.useEffect(()=>{const back=BackHandler.addEventListener('hardwareBackPress',()=>{turnBack();return false});return ()=>back.remove()},[])
  const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)?v:null
  const home=()=>router.replace('/(tabs)/search')
  const locationId=typeof query.locationId==='string'?query.locationId:draft.locationId
  return <WeatherScreen origin={{kind:'public',id:locationId,version:0,locationId,
    checkIn:date(query.checkIn),checkOut:date(query.checkOut)}}
    back={()=>router.canGoBack()?router.back():home()} choose={home}/>
}
