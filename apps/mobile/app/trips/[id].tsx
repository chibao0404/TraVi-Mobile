import {Redirect,useLocalSearchParams,useRouter} from 'expo-router'
import {session} from '../../src/core/session/native'
import {TripPage} from '../../src/features/trips/TripPage'

export default function Route(){
  const router=useRouter(),{id,from}=useLocalSearchParams<{id?:string,from?:string}>()
  if(session.user?.kind!=='REGISTERED'||typeof id!=='string')return <Redirect href="/(tabs)/trips"/>
  return <TripPage key={id} id={id} back={()=>router.replace(from==='chat'?'/(tabs)/assistant':'/(tabs)/trips')}/>
}
