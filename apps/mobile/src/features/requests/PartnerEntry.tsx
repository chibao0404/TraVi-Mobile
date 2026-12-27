import {useRouter} from 'expo-router'
import {fresh,scope,useInboxQuery} from '../../data/support.api'
import {Action} from '../../shared/ui/Action'

/** Only accounts that manage a hotel see this. The server refuses the list to everyone else. */
export function PartnerEntry({busy}:{busy:boolean}){
  const router=useRouter(),who=scope(),{data}=useInboxQuery(who,{skip:busy||!who.uid,refetchOnMountOrArgChange:fresh.inbox})
  if(!data)return null
  const open=data.items.filter(r=>r.status==='OPEN').length
  return <Action outline icon="message-text-outline" title={'Yêu cầu của khách'+(open?' · '+open+' đang chờ':'')} disabled={busy} onPress={()=>router.replace('/partner')}/>
}
