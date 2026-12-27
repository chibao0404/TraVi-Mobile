import {Pressable,StyleSheet,Text,View} from 'react-native'
import React from 'react'
import {bedText} from '../../../domain/beds'
import {vnd} from '../../../core/i18n/vi'
import {type Result,type Room,shortPolicy,whereText} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {labels} from '../../../shared/ui/labels'
import {Photo} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c,font} from '../../../shared/ui/tokens'
import {Price} from './Price'

export type Card = Result['items'][number]

export function attribute(room: Room, key: string) {
  const entry = room.attributes.find(item => item.attribute === key)
  if (!entry || entry.value === null) return 'Chưa rõ'
  return (entry.value ? 'Có' : 'Không') + (entry.provenance === 'CURATED_VISUAL' ? ' · Theo ảnh' : ' · Danh mục')
}

export function matches(item: Card) {
  return [
    item.matched.length && 'Khớp · ' + labels(item.matched),
    item.unmatched.length && 'Không khớp · ' + labels(item.unmatched),
    item.unknown.length && 'Chưa rõ · ' + labels(item.unknown)
  ].filter(Boolean).join('\n')
}

export function CompareToggle({selected, toggle, label, compact=false}: {compact?:boolean, selected:boolean, toggle:()=>void, label?:string}) {
  return <Action selected={selected} label={label} title={selected?'Đã chọn':compact?'+ So sánh':'Thêm vào so sánh'} onPress={toggle}/>
}

export function RoomCard({item, open, selected, toggle, save, feedback}: {
  item: Card
  open: () => void
  selected?: boolean
  save?: () => void
  feedback?: React.ReactNode
  toggle?: () => void
}) {
  const {room, price} = item
  return <View testID={'room-card-'+room.id} style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Mở ' + room.name}
      accessibilityHint={item.hotelName + ', ' + vnd(price.totalVnd) + ' toàn kỳ. ' + shortPolicy(room.policy.summary)}
      onPress={open} style={({pressed})=>({gap: 5,opacity: pressed?0.9:1,transform:[{scale: pressed?0.98:1}]})}>
      <Photo room={room}/>
      <Text style={s.name}>{room.name}</Text>
      <Price price={price}/>
      <View style={s.row}>
        <Text style={s.note}>{item.hotelName}</Text>
        <Text style={styles.capacity}>Tối đa {room.capacity} khách</Text>
      </View>
      {!!bedText(room)&&<Text style={s.label}>{bedText(room)}</Text>}
      {!!whereText(item)&&<Text style={s.note}>{whereText(item)}</Text>}
      <Text style={s.note}>Đã gồm thuế, phí</Text>
      <Text style={s.note}>{shortPolicy(room.policy.summary)}</Text>
      {!!matches(item) && <Text style={styles.match}>{matches(item)}</Text>}
    </Pressable>
    {feedback}
    {toggle && <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between'}}>
      {save&&<Action outline title="Lưu" label={'Lưu '+room.name} icon="bookmark-outline" onPress={save}/>}
      <CompareToggle compact selected={!!selected} label={room.name} toggle={toggle}/>
    </View>}
  </View>
}

export const styles = StyleSheet.create({
  card: {gap:9, padding:9, borderRadius:22, borderWidth:1, borderColor:c.divider},
  caption: {fontSize:font.roomCaption.size, lineHeight:font.roomCaption.lineHeight, color:c.textSecondary},
  capacity:{backgroundColor:c.surfaceSubtle,color:c.textPrimary,paddingHorizontal:8,paddingVertical:6,borderRadius:12,fontWeight:'600'},
  match: {color:c.textPrimary, backgroundColor:c.surfaceSubtle, padding:8, borderRadius:12},
  row: {flexDirection:'row'},
  cell: {padding:8, gap:8, borderLeftWidth:StyleSheet.hairlineWidth,borderColor:c.divider},
  criterion: {borderTopWidth:1,borderColor:c.divider,paddingVertical:8},
  heading: {color:c.textPrimary,fontWeight:'600',fontSize:14,paddingHorizontal:8}
})
