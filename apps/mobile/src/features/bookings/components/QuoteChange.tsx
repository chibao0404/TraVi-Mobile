import {Text,View} from 'react-native'
import {localDate,vnd} from '../../../core/i18n/vi'
import type {Quote} from '../../../domain/booking'
import {s} from '../../../shared/ui/styles'

export function QuoteChange({before:prior,after:q}:{before:Quote,after:Quote}){
  return <View style={s.panel}>
    <Text style={s.name}>Báo giá cũ → mới</Text>
    <Text style={s.price}>{vnd(prior.price.totalVnd)} → {vnd(q.price.totalVnd)}</Text>
    {q.price.nights.map(n=>{
      const before=prior.price.nights.find(x=>x.date===n.date)
      return before&&<Text key={n.date} style={s.note}>{localDate(n.date)} · {vnd(before.totalVnd)} → {vnd(n.totalVnd)}</Text>
    })}
    <Text style={s.note}>{prior.policy.version===q.policy.version&&prior.policy.summary===q.policy.summary?'Chính sách không đổi':'Chính sách cũ: '+prior.policy.summary+' · Mới: '+q.policy.summary}</Text>
  </View>
}
