import {Text,View} from 'react-native'
import {localDate,vnd} from '../../core/i18n/vi'
import {codeOf,fresh,scope,useUnwatchMutation,useWatchesQuery} from '../../data/support.api'
import {priceMove,problem} from '../../domain/request'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

/** Rooms whose price the guest follows. Hidden while there is none, so the trips tab stays short. */
export function WatchList({search}:{search:(locationId:string,label:string,checkIn:string,checkOut:string)=>void}){
  const who=scope(),{data}=useWatchesQuery(who,{skip:!who.uid,refetchOnMountOrArgChange:fresh.watches}),[stop,{isLoading,error}]=useUnwatchMutation()
  if(!data?.items.length)return null
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={s.name}>Giá đang theo dõi</Text>
    {data.items.map(w=>{
      const {down,by}=priceMove(w)
      return <View key={w.id} style={[s.panel,{gap:4}]}>
        <Text style={s.label}>{w.hotelName}</Text>
        <Text style={s.note}>{w.roomName} · {localDate(w.checkIn).slice(0,5)} → {localDate(w.checkOut)}</Text>
        <View style={s.row}><Text style={s.price}>{vnd(w.lastVnd)}</Text>
          <Text style={[s.note,{color:down?c.success:c.textSecondary}]}>{by?(down?'Giảm ':'Tăng ')+vnd(by):'Giá chưa đổi'}</Text></View>
        <Text style={s.note}>{w.roomsLeft?'Còn '+w.roomsLeft+' phòng · Chưa giữ phòng':'Đã hết phòng cho kỳ này'}</Text>
        <View style={{flexDirection:'row',gap:8}}>
          <View style={{flex:1}}><Action small outline title="Ngừng theo dõi" label={'Ngừng theo dõi '+w.hotelName} disabled={isLoading} onPress={()=>void stop({...who,id:w.id})}/></View>
          <View style={{flex:1}}><Action small solid title="Tìm kỳ này" label={'Tìm lại '+w.hotelName} onPress={()=>search(w.locationId,w.city,w.checkIn,w.checkOut)}/></View>
        </View>
      </View>
    })}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.bad}>{problem(codeOf(error))}</Text>}
  </View>
}
