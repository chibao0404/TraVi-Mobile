import {Text,View} from 'react-native'
import {useEffect,useState} from 'react'
import {session} from '../../../core/session/native'
import {Journal} from '../../../data/booking-journal'
import type {OpenFlow} from '../../../data/bookings.api'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'

export function RecoveryCard({open}:{open:OpenFlow}){
  const [pending,set]=useState(false)
  useEffect(()=>{let active=true
    void new Journal(session).read().then(v=>{if(active)set(!!v)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  return pending?<View style={s.panel}><Text style={s.name}>Chưa rõ kết quả yêu cầu</Text>
    <Action outline title="Kiểm tra yêu cầu" onPress={()=>open('result')}/></View>:null
}
