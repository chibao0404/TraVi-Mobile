import {Redirect,useLocalSearchParams,useRouter} from 'expo-router'
import {session} from '../src/core/session/native'
import {Onboarding} from '../src/features/onboarding/Onboarding'

// Answers belong to an account. A guest or a fresh start goes home.
export default function Route(){
  const router=useRouter(),{from}=useLocalSearchParams<{from?:string}>()
  if(session.user?.kind!=='REGISTERED')return <Redirect href="/(tabs)/search"/>
  const next=()=>router.replace(from==='account'?'/account':'/(tabs)/search')
  return <Onboarding done={next} leave={next}/>
}
