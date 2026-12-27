import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {useState} from 'react'
import {Pressable,Text,View} from 'react-native'
import {facilityIcon} from '../../../shared/ui/facility-icon'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {grid} from './Amenities'

// What guests ask about most stands first. The rest keeps the order of the source.
const first=[/bể bơi/i,/^(spa|massage)/i,/biển/i,/xông hơi|tắm khoáng|tắm bùn/i,/gym|yoga/i,/nhà hàng/i,/sân bay/i,/đỗ xe/i,/thang máy/i,/gia đình/i]
const place=(name:string)=>{const i=first.findIndex(x=>x.test(name));return i<0?first.length:i}
const few=8
/** Everything the hotel lists for the whole building, such as the pool and the spa. */
export function Facilities({names}:{names?:string[]}){
  const [open,setOpen]=useState(false)
  if(!names?.length)return null
  const all=names.map((name,i)=>({name,i})).sort((a,b)=>place(a.name)-place(b.name)||a.i-b.i).map(x=>x.name)
  return <View style={{gap:8}}>
    <Text accessibilityRole="header" style={s.name}>Tiện ích khách sạn</Text>
    <View style={grid.grid}>{(open?all:all.slice(0,few)).map(name=><View key={name} accessible accessibilityLabel={name} style={grid.item}>
      <Icon name={facilityIcon(name)} size={19} color={c.brand}/><Text style={grid.text}>{name}</Text>
    </View>)}</View>
    {all.length>few&&<Pressable accessibilityRole="button" accessibilityState={{expanded:open}} hitSlop={10} onPress={()=>setOpen(!open)}>
      <Text style={[s.label,{color:c.brand}]}>{open?'Thu gọn':'Xem tất cả '+all.length+' tiện ích'}</Text>
    </Pressable>}
  </View>
}
/** The description without the lines that only repeat the facilities. */
export const withoutFacilities=(text:string,names:string[]=[])=>text.split('\n').filter(line=>{
  const items=line.replace(/^[^:]+: /,'').split(', ')
  return !line.includes(': ')||!items.every(x=>names.includes(x))
}).join('\n')
