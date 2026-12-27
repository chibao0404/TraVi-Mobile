import {Text,View} from 'react-native'
import {useRouter} from 'expo-router'
import {session} from '../../core/session/native'
import {codeOf,fresh,scope,useUnwatchMutation,useWatchesQuery,useWatchMutation} from '../../data/support.api'
import {problem} from '../../domain/request'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'

/** Follows the price of this room for these dates. The server checks it and tells the guest under the bell. */
export function WatchToggle({roomId,checkIn,checkOut}:{roomId:string,checkIn:string,checkOut:string}){
  const router=useRouter(),member=session.user?.kind==='REGISTERED',who=scope()
  const {data}=useWatchesQuery(who,{skip:!member,refetchOnMountOrArgChange:fresh.watches})
  const [add,adding]=useWatchMutation(),[stop,stopping]=useUnwatchMutation()
  const on=data?.items.find(w=>w.roomId===roomId&&w.checkIn===checkIn&&w.checkOut===checkOut),busy=adding.isLoading||stopping.isLoading,failed=adding.error??stopping.error
  function press(){
    if(!member)return router.replace('/auth/login')
    adding.reset();stopping.reset()
    void (on?stop({...who,id:on.id}):add({...who,roomId,checkIn,checkOut}))
  }
  return <View style={{gap:4}}>
    <View style={{alignSelf:'flex-start'}}><Action small selected={!!on} icon={on?'bell-check-outline':'bell-plus-outline'} title={on?'Đang theo dõi giá':'Theo dõi giá'} disabled={busy} onPress={press}/></View>
    {!!failed&&<Text accessibilityLiveRegion="polite" style={s.bad}>{problem(codeOf(failed))}</Text>}
  </View>
}
