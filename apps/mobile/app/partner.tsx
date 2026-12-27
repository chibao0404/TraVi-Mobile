import {Redirect,useRouter} from 'expo-router'
import {Provider} from 'react-redux'
import {session} from '../src/core/session/native'
import {store} from '../src/data/store'
import {PartnerInbox} from '../src/features/requests/PartnerInbox'

export default function Route(){
  const router=useRouter()
  if(session.user?.kind!=='REGISTERED')return <Redirect href="/account"/>
  return <Provider store={store}><PartnerInbox back={()=>router.replace('/account')}/></Provider>
}
