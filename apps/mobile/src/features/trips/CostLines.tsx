import {Text,View} from 'react-native'
import {costLines,type TripPlan} from '../../domain/trip'
import {s} from '../../shared/ui/styles'
import {c} from '../../shared/ui/tokens'

/** The cost table of a trip, the same in the chat and on the saved page. */
export function CostLines({costs}:{costs:TripPlan['costs']}){
  return <>{costLines(costs).map(({name,value,over})=><View key={name} style={s.row}>
    <Text style={s.note}>{name}</Text><Text style={[s.label,over&&{color:c.danger}]}>{value}</Text></View>)}</>
}
