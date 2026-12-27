import {Text,View} from 'react-native'
import {useEffect,useState} from 'react'
import {localDate,vnd} from '../../../core/i18n/vi'
import {roomInfo} from '../../../data/store'
import type {Booking,Quote} from '../../../domain/booking'
import {dates} from '../../../shared/ui/labels'
import {catalogImage} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {SaleTag} from '../../flash-sale/SaleTag'
import {SavedRoomItem} from '../../stays/components/SavedRoomItem'

export function Summary({row,compact=false,retry=0}:{retry?:number,row:Booking|Quote,compact?:boolean}){
  const own='room' in row?row.room:undefined
  const [read,set]=useState<{name:string,hotel:string,imageId?:string,capacity:number}>()
  // A booking brings its own names. Only a quote reads the room, which is still on sale.
  const room=own?{...own,hotel:own.hotelName,imageId:own.imageId??undefined}:read
  useEffect(()=>{
    if(room)return
    let active=true
    void (async()=>{
      const {room:r,hotel}=await roomInfo(row.roomId)
      if(active)set({name:r.name,hotel,imageId:catalogImage(r)?.id,capacity:r.capacity})
    })().catch(()=>{})
    return ()=>{active=false}
  },[row.roomId,retry])
  const {criteria:x,price}=row
  return <>
    <View style={compact?{gap:6}:s.panel}>
      <SavedRoomItem id={row.roomId} room={room??'Phòng '+row.roomId.slice(0,8)}/>
      <Text style={s.label}>{dates(x.checkIn!,x.checkOut!)}</Text>
      <Text style={s.note}>{price.nights.length} đêm · {row.rooms?row.rooms.reduce((n,r)=>n+r.quantity,0):1} phòng · {x.guests} khách{room&&!row.rooms?' · Phòng tối đa '+room.capacity+' khách':''}</Text>
      {row.rooms?.map(r=><View key={r.roomId} style={s.row}><Text style={[s.label,{flexShrink:1}]}>{r.quantity} × {r.name} · {r.guests} khách</Text><Text style={s.note}>{r.percentOff?'−'+r.percentOff+'% · ':''}{vnd(r.totalVnd)}</Text></View>)}
      {row.stayId&&<Text style={s.note}>Liên kết với kỳ đã lưu</Text>}
      <SaleTag sale={price.flashSale} nights={price.nights.length}/>
      {compact&&<Text style={s.price}>{vnd(price.totalVnd)}</Text>}
    </View>
    {!compact&&<>
      <View style={s.panel}>
        <Text style={s.name}>Chi tiết giá</Text>
        {price.nights.map(n=><View style={s.line} key={n.date}>
          <View style={s.row}><Text style={s.label}>Đêm {localDate(n.date)}</Text><Text style={s.label}>{vnd(n.totalVnd)}</Text></View>
          {price.flashSale?.nights.filter(x=>x.date===n.date).map(x=><Text key="sale" style={[s.note,{color:c.brand}]}>Flash Sale −{price.flashSale!.percentOff}% · Giá gốc {vnd(x.originalTotalVnd)}</Text>)}
          <Text style={s.note}>{row.rooms?'Giá các phòng':'Giá phòng'} {vnd(n.baseVnd)} · Thuế {vnd(n.taxVnd)} · Phí {vnd(n.feeVnd)}</Text>
        </View>)}
        <View style={s.row}><Text style={s.name}>Tổng cộng</Text><Text style={s.price}>{vnd(price.totalVnd)}</Text></View>
        <Text style={s.note}>Đã gồm thuế và phí cho toàn bộ kỳ</Text>
      </View>
      <View style={s.panel}><Text style={s.name}>Chính sách hủy</Text><Text style={s.note}>{row.policy.summary}</Text></View>
    </>}
  </>
}
