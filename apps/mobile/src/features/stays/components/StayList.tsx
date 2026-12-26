import {Pressable,Text,View} from 'react-native'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {RecoveryCard} from '../../bookings/components/RecoveryCard'
import {Transactions} from '../../bookings/Transactions'
import type {StaysModel} from '../useStays'
import {Recheck} from './SavedRoomItem'
import {Summary} from './StaySummary'

export function StayList({model}:{model:StaysModel}){
  const {booked,busy,detail,error,home,load,offline,position,retry,rows,segment,transaction}=model
  return <>
    <View style={[s.row,{gap:8}]}>{['Đã lưu','Đã đặt'].map((name,i)=>
      <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected:booked===!!i}}
        style={[s.action,{flex:1,backgroundColor:booked===!!i?c.brandTint:c.canvas}]}
        onPress={()=>{segment(!!i);if(position)position.booked=!!i}}><Text style={[s.label,{color:booked===!!i?c.brand:c.textSecondary}]}>{name}</Text></Pressable>)}</View>
    {transaction&&<RecoveryCard open={transaction}/>}
    {booked?transaction&&<Transactions kind="list" open={transaction} back={home}/>:<>
    {!busy&&!error&&!rows.length&&!offline&&<><Text style={s.name}>Chưa có kỳ lưu trú đã lưu</Text><Action solid title="Tìm phòng" onPress={home}/></>}
    {rows.map(row=><View key={row.id} style={s.panel}><Text style={s.label}>{row.label}</Text>
      <Summary criteria={row.criteria}/>
      <Text style={s.note}>{row.candidateRoomIds.length} phương án · {row.watchId?'Có theo dõi':'Chưa theo dõi'}</Text>
      {row.candidatesNeedRefresh&&<Recheck/>}
      <Action outline title="Xem chi tiết" disabled={busy} onPress={()=>void detail(row)}/></View>)}
    </>}
    {!booked&&<Action title="Tải lại" disabled={busy} onPress={()=>offline&&retry?retry():void load()}/>}
  </>
}
