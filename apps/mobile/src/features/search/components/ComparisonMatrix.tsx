import {Animated,Text,useWindowDimensions,View} from 'react-native'
import React from 'react'
import {bedText} from '../../../domain/beds'
import {vnd} from '../../../core/i18n/vi'
import {shortPolicy,whereText} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {attr} from '../../../shared/ui/labels'
import {Photo} from '../../../shared/ui/RoomPhoto'
import {s} from '../../../shared/ui/styles'
import {c,font} from '../../../shared/ui/tokens'
import {attribute,type Card,matches,styles} from './RoomCard'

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
    ['Vị trí', item => whereText(item) || 'Chưa rõ khoảng cách'],
    ['Giường', item => bedText(item.room) || 'Chưa rõ'],
    ['Sức chứa', item => item.room.capacity + ' khách'],
    ['Chính sách hủy', item => shortPolicy(item.room.policy.summary)]
  ]
  if (items.some(matches)) rows.push(['Mức độ phù hợp', item => matches(item) || 'Chưa rõ'])
  for (const key of Object.keys(attr).filter(key => !key.endsWith('_bed') || !items.every(item => item.room.beds?.length))) rows.push([attr[key], item => attribute(item.room, key)])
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
