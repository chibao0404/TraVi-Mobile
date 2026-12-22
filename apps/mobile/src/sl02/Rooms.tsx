import React from 'react'
import {Animated, Pressable, StyleSheet, Text, View, useWindowDimensions} from 'react-native'
import type {Result, Room} from './model'
import {Action, Photo, catalogImage, attr, c, font, labels, s} from './ui'
import {vnd} from '../sl01/vi'

type Card = Result['items'][number]

export function attribute(room: Room, key: string) {
  const entry = room.attributes.find(item => item.attribute === key)
  if (!entry || entry.value === null) return 'Chưa rõ'
  return (entry.value ? 'Có' : 'Không') + (entry.provenance === 'CURATED_VISUAL' ? ' · Theo ảnh' : ' · Danh mục')
}

function matches(item: Card) {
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
      accessibilityHint={item.hotelName + ', ' + vnd(price.totalVnd) + ' toàn kỳ. ' + room.policy.summary}
      onPress={open} style={{gap: 5}}>
      <Photo room={room}/>
      {!!catalogImage(room) && <Text style={styles.caption}>Ảnh danh mục mô phỏng</Text>}
      <Text style={s.name}>{room.name}</Text>
      <Text style={s.price}>{vnd(price.totalVnd)} · Toàn kỳ</Text>
      <View style={s.row}>
        <Text style={s.note}>{item.hotelName}</Text>
        <Text style={styles.capacity}>Tối đa {room.capacity} khách</Text>
      </View>
      <Text style={s.note}>{price.nights.length} đêm · Đã gồm thuế, phí</Text>
      <Text style={s.note}>{room.policy.summary}</Text>
      {!!matches(item) && <Text style={styles.match}>{matches(item)}</Text>}
    </Pressable>
    {feedback}
    {toggle && <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between'}}>
      {save&&<Action outline title="Lưu" label={'Lưu '+room.name} icon="bookmark-outline" onPress={save}/>}
      <CompareToggle compact selected={!!selected} label={room.name} toggle={toggle}/>
    </View>}
  </View>
}

export function ComparisonMatrix({items, choose, remove}: {
  items: Card[]
  choose: (id: string) => void
  remove: (id: string) => void
}) {
  const {width, fontScale} = useWindowDimensions()
  const [viewport, setViewport] = React.useState(width - 40)
  const scrollX = React.useRef(new Animated.Value(0)).current
  const column = Math.max(Math.min(156 * fontScale, viewport), viewport / 2)
  const rows: [string, (item: Card) => string][] = [
    ['Tổng toàn kỳ · Đã gồm thuế, phí', item => vnd(item.price.totalVnd)],
    ['Cơ sở', item => item.hotelName],
    ['Sức chứa', item => item.room.capacity + ' khách'],
    ['Chính sách hủy', item => item.room.policy.summary]
  ]
  if (items.some(matches)) rows.push(['Mức độ phù hợp', item => matches(item) || 'Chưa rõ'])
  for (const key of Object.keys(attr)) rows.push([attr[key], item => attribute(item.room, key)])
  return <Animated.ScrollView horizontal nestedScrollEnabled accessibilityLabel="Bảng so sánh phòng"
    onLayout={event => {
      const measured = event.nativeEvent.layout.width
      if (measured > 0) setViewport(measured)
    }}
    scrollEventThrottle={16}
    onScroll={Animated.event([{nativeEvent:{contentOffset:{x:scrollX}}}], {useNativeDriver:true})}
    contentContainerStyle={{flexDirection:'column'}}>
    <View style={styles.row}>{items.map(({room}) =>
      <View key={room.id} style={[styles.cell,{width:column}]}>
        <Photo room={room}/><Text style={s.name}>{room.name}</Text>
        <Action title={'Chọn ' + room.name} solid onPress={() => choose(room.id)}/>
      </View>)}</View>
    {rows.map(([label, value], index) => {
      const different = new Set(items.map(value)).size > 1
      return <View key={label} style={styles.criterion}>
      <Animated.View testID={'criterion-'+label} style={{width:viewport,transform:[{translateX:scrollX}]}}>
        <Text accessibilityRole="header" style={styles.heading}>{label}</Text>
      </Animated.View>
      <View style={styles.row}>{items.map(item =>
        <View key={item.room.id} style={[styles.cell,{width:column}]}>
          <Text accessibilityLabel={[item.room.name,label,value(item)].join(', ')}
            style={[s.note, index === 0 && {fontSize:font.roomTitle.size}, different && {fontWeight:'600',color:c.textPrimary}]}>{value(item)}</Text>
        </View>)}</View>
    </View>})}
    <View style={styles.row}>{items.map(({room}) =>
      <View key={room.id} style={{width:column}}>
        <Action outline title="Bỏ chọn" label={'Bỏ ' + room.name} onPress={() => remove(room.id)}/>
      </View>)}</View>
  </Animated.ScrollView>
}

const styles = StyleSheet.create({
  card: {gap:12, padding:12, borderRadius:22, borderWidth:1, borderColor:c.divider},
  caption: {fontSize:font.roomCaption.size, lineHeight:font.roomCaption.lineHeight, color:c.textSecondary},
  capacity:{backgroundColor:c.surfaceSubtle,color:c.textPrimary,paddingHorizontal:10,paddingVertical:6,borderRadius:12,fontWeight:'600'},
  match: {color:c.textPrimary, backgroundColor:c.surfaceSubtle, padding:10, borderRadius:12},
  row: {flexDirection:'row'},
  cell: {padding:8, gap:8, borderLeftWidth:StyleSheet.hairlineWidth,borderColor:c.divider},
  criterion: {borderTopWidth:1,borderColor:c.divider,paddingVertical:8},
  heading: {color:c.textPrimary,fontWeight:'600',fontSize:16,paddingHorizontal:8}
})
