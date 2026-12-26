import {Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import type {Result} from '../../../domain/catalog'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {SaleTag} from '../../flash-sale/SaleTag'

/** The amount to pay for the whole stay is the largest text. The average helps to compare with the prices per night. */
export function Price({price,big=false}:{price:Result['items'][number]['price'],big?:boolean}){
  const nights=price.nights.length
  return <View style={{gap:2,flexShrink:1}}>
    <SaleTag sale={price.flashSale} nights={nights}/>
    <Text style={[s.price,{color:c.brand,fontSize:big?28:24,lineHeight:big?36:32,letterSpacing:-.4}]}>{vnd(price.totalVnd)}</Text>
    <Text style={s.note}>{nights>1?'Tổng '+nights+' đêm · trung bình '+vnd(Math.round(price.totalVnd/nights))+'/đêm':'Tổng 1 đêm'}</Text>
  </View>
}
