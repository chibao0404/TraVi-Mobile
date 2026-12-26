import {Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import type {Criteria} from '../../../domain/criteria'
import {dates} from '../../../shared/ui/labels'
import {s} from '../../../shared/ui/styles'

export function Summary({criteria:x}:{criteria:Criteria}){
  return <View style={{gap:4}}>
    <Text style={s.name}>{dates(x.checkIn??'',x.checkOut??'')}</Text>
    <Text style={s.note}>{x.guests} khách · {x.budgetTotalVnd===null?'Chưa giới hạn ngân sách':vnd(x.budgetTotalVnd)+' toàn kỳ'}</Text>
  </View>
}
