import {Text,View} from 'react-native'
import {vnd} from '../../core/i18n/vi'
import type {FlashPrice} from '../../domain/catalog'
import {styles} from './FlashSale'

/** The original price and the saving. The final total is shown next to it by each screen. */
export function SaleTag({sale,nights}:{sale?:FlashPrice,nights:number}){
  const part=sale&&sale.nights.length<nights?' · '+sale.nights.length+'/'+nights+' đêm':''
  return sale?<View accessible accessibilityLabel={'Flash Sale giảm '+sale.percentOff+' phần trăm'+part+', giá gốc '+vnd(sale.originalTotalVnd)} style={styles.tag}>
    <Text style={styles.chip}>Flash Sale −{sale.percentOff}%{part}</Text>
    <Text style={styles.old}>{vnd(sale.originalTotalVnd)}</Text>
  </View>:null
}
