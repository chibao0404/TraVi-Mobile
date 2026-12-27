import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {Pressable,Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {type Combo,shortPolicy,whereText} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {labels} from '../../../shared/ui/labels'
import {Photo} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {SaleTag} from '../../flash-sale/SaleTag'

const share=(guests:number,quantity:number)=>guests%quantity?Math.floor(guests/quantity)+'–'+Math.ceil(guests/quantity):String(guests/quantity)
export function ComboCard({item,nights,book,open}:{item:Combo,nights:number,book?:()=>void,open?:()=>void}){
  const where=whereText(item)
  return <View testID={'combo-'+item.rooms.map(r=>r.room.id+'x'+r.quantity).join('+')} style={s.panel}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Xem '+item.hotelName} disabled={!open} onPress={open} style={({pressed})=>({gap:6,opacity:pressed?.75:1})}>
      <Photo room={item.rooms[0].room}/>
      <Text style={s.name}>{item.hotelName}</Text>
      {!!where&&<Text style={s.note}>{where}</Text>}
    </Pressable>
    {item.rooms.map(({room,quantity,guests,totalVnd,percentOff,originalTotalVnd})=><View key={room.id} style={[s.line,{gap:2}]}>
      <View style={s.row}><Text style={[s.label,{flexShrink:1}]}>{quantity} × {room.name}</Text><Text style={s.label}>{vnd(totalVnd)}</Text></View>
      <Text style={s.note}>{share(guests,quantity)} khách/phòng · Tối đa {room.capacity} khách/phòng</Text>
      {!!percentOff&&<Text style={[s.note,{color:c.brand}]}>Flash Sale −{percentOff}% · Giá gốc {vnd(originalTotalVnd??totalVnd)}</Text>}
    </View>)}
    <SaleTag sale={item.flashSale} nights={nights}/>
    <View style={s.row}><Text style={s.label}>{item.roomCount} phòng · {item.guests} khách</Text><Text style={s.price}>{vnd(item.totalVnd)}</Text></View>
    <Text style={s.note}>{nights} đêm · Đã gồm thuế, phí · Khoảng {vnd(Math.round(item.totalVnd/item.guests/1000)*1000)}/khách</Text>
    <Text style={s.note}>{shortPolicy(item.rooms[0].room.policy.summary)}</Text>
    {!!item.matched.length&&<Text style={s.label}>Khớp · {labels(item.matched)}</Text>}
    <Action solid icon="bed-double-outline" title={'Đặt combo '+item.roomCount+' phòng'} label={'Đặt combo '+item.roomCount+' phòng, '+item.hotelName+', '+vnd(item.totalVnd)} disabled={!book} onPress={()=>book?.()}/>
  </View>
}
/** Ways to split a group over several rooms. The red banner only shows when no single room is big enough. */
export function Combos({items,alone,rooms,guests,nights,book,open}:{open?:(item:Combo)=>void,rooms?:number,items:Combo[],alone:boolean,guests:number,nights:number,book?:(item:Combo)=>void}){
  if(!items.length)return null
  const from=Math.min(...items.map(x=>x.totalVnd))
  return <View style={{gap:9}}>
    {alone?<View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{flexDirection:'row',gap:8,backgroundColor:c.danger,borderRadius:16,padding:10}}>
      <Icon name="account-group-outline" size={22} color="white"/>
      <View style={{flex:1,gap:4}}>
        <Text style={[s.label,{color:'white'}]}>Không có phòng đơn lẻ nào phù hợp cho {guests} khách</Text>
        <Text style={[s.note,{color:'white'}]}>Bạn có thể ghép nhiều phòng cùng khách sạn, từ {vnd(from)} cả kỳ. Đặt trọn trong một đơn.</Text>
      </View>
    </View>:<View style={{gap:4}}>
      <Text accessibilityRole="header" style={s.name}>{rooms?rooms+' phòng trong cùng khách sạn':'Hoặc ghép nhiều phòng'}</Text>
      <Text style={s.note}>Cùng khách sạn, đặt trọn trong một đơn, từ {vnd(from)}.</Text>
    </View>}
    {items.map(item=><ComboCard key={item.rooms.map(r=>r.room.id+r.quantity).join()} item={item} nights={nights} open={open&&(()=>open(item))} book={book&&(()=>book(item))}/>)}
  </View>
}
