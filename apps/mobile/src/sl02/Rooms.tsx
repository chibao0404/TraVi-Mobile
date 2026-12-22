import React from 'react'
import {Animated, Pressable, StyleSheet, Text, View, useWindowDimensions} from 'react-native'
import type {Result, Room} from './model'
import {Action, Photo, attr, c, font, labels, s} from './ui'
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

export function RoomCard({item, open, selected, toggle}: {
  item: Card
  open: () => void
  selected?: boolean
  toggle?: () => void
}) {
  const {room, price} = item
  return <View testID={'room-card-'+room.id} style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Mở ' + room.name}
      accessibilityHint={item.hotelName + ', ' + vnd(price.totalVnd) + ' toàn kỳ. ' + room.policy.summary}
      onPress={open} style={{gap: 5}}>
      <Photo room={room}/>
      {!!room.images.length && <Text style={styles.caption}>Ảnh danh mục mô phỏng</Text>}
      <Text style={s.name}>{room.name}</Text>
      <Text style={s.price}>{vnd(price.totalVnd)} · Toàn kỳ</Text>
      <Text style={s.note}>{item.hotelName} · Tối đa {room.capacity} khách</Text>
      <Text style={s.note}>{price.nights.length} đêm · Đã gồm thuế, phí</Text>
      <Text style={s.note}>{room.policy.summary}</Text>
      {!!matches(item) && <Text style={styles.match}>{matches(item)}</Text>}
    </Pressable>
    {toggle && <View style={[styles.pill, selected && s.tint]}>
      <Action selected={selected} label={room.name} title={selected ? '✓ Đã chọn' : '+ So sánh'} onPress={toggle}/>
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
    {rows.map(([label, value], index) => <View key={label} style={styles.criterion}>
      <Animated.View testID={'criterion-'+label} style={{width:viewport,transform:[{translateX:scrollX}]}}>
        <Text accessibilityRole="header" style={styles.heading}>{label}</Text>
      </Animated.View>
      <View style={styles.row}>{items.map(item =>
        <View key={item.room.id} style={[styles.cell,{width:column}]}>
          <Text accessibilityLabel={[item.room.name,label,value(item)].join(', ')}
            style={index === 0 ? s.name : s.note}>{value(item)}</Text>
        </View>)}</View>
    </View>)}
    <View style={styles.row}>{items.map(({room}) =>
      <View key={room.id} style={{width:column}}>
        <Action title="Bỏ lựa chọn" label={'Bỏ ' + room.name} onPress={() => remove(room.id)}/>
      </View>)}</View>
  </Animated.ScrollView>
}

const styles = StyleSheet.create({
  card: {gap:12, padding:12, borderRadius:22, borderWidth:1, borderColor:c.divider},
  caption: {fontSize:font.roomCaption.size, lineHeight:font.roomCaption.lineHeight, color:c.textSecondary},
  match: {color:c.textPrimary, backgroundColor:c.surfaceSubtle, padding:10, borderRadius:12},
  pill: {alignSelf:'flex-end',borderRadius:26,borderWidth:1,borderColor:c.divider},
  row: {flexDirection:'row'},
  cell: {padding:8, gap:8, borderLeftWidth:StyleSheet.hairlineWidth,borderColor:c.divider},
  criterion: {borderTopWidth:1,borderColor:c.divider,paddingVertical:8},
  heading: {color:c.textPrimary,fontWeight:'600',fontSize:16,paddingHorizontal:8}
})
