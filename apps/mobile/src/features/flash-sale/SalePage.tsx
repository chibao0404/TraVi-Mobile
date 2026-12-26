import {ScrollView,Text,View} from 'react-native'
import {useState} from 'react'
import {session} from '../../core/session/native'
import {type FlashItem} from '../../domain/catalog'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {clock,Countdown,SaleCard,SlotTabs,useFlashFeed} from './FlashSale'

/** Every offer of one time slot as a full-width list. */
export function SalePage({busy,inset,start,open}:{busy:boolean,inset:number,start?:string,open:(item:FlashItem)=>void}){
  const {failed,retry,slots,offset,now}=useFlashFeed(busy,session.port.uid()),[picked,pick]=useState(start)
  const slot=slots?.find(x=>x.startsAt===picked)??slots?.[0]
  if(!slots)return failed?<Action outline title="Tải lại Flash Sale" icon="refresh" onPress={retry}/>:<Text style={s.note}>Đang tải…</Text>
  if(!slot)return <Text style={s.note}>Chưa có khung giờ Flash Sale nào.</Text>
  const live=Date.parse(slot.startsAt)<=now
  return <View style={{gap:14}}>
    <SlotTabs slots={slots} active={slot} now={now} inset={inset} pick={pick}/>
    <View style={s.row}>
      <Text style={s.label}>{clock(slot.startsAt)}–{clock(slot.endsAt)} · {slot.items.length} khách sạn</Text>
      <Countdown key={slot.startsAt+live} until={live?slot.endsAt:slot.startsAt} offset={offset} label={live?'Kết thúc sau':'Bắt đầu sau'} done={retry}/>
    </View>
    {!live&&<Text style={s.note}>Giá và mức giảm sẽ hiện khi khung giờ này mở.</Text>}
    {slot.items.map(item=><SaleCard key={item.id} item={item} live={live} start={clock(slot.startsAt)} open={()=>open(item)}/>)}
  </View>
}
