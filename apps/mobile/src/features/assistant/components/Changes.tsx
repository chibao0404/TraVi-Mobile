import {Text,View} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {sorts} from '../../../domain/catalog'
import {s} from '../../../shared/ui/styles'
import {c} from '../../../shared/ui/tokens'
import {type Criteria,period} from '../criteria-text'

const sortName=(key:string)=>sorts.find(([k])=>k===key)?.[1]??key
export function Changes({a,b}:{a:Criteria,b:Criteria}){
 const lines=[['Ngày lưu trú',period(a),period(b)],['Số khách',String(a.guests),String(b.guests)],['Số phòng',a.rooms?String(a.rooms):'Tự chọn',b.rooms?String(b.rooms):'Tự chọn'],['Ngân sách toàn kỳ',a.budgetTotalVnd?vnd(a.budgetTotalVnd):'Chưa đặt',b.budgetTotalVnd?vnd(b.budgetTotalVnd):'Chưa đặt'],['Thứ tự',sortName(a.sort),sortName(b.sort)]]
 return <>{lines.filter(([,l,r])=>l!==r).map(([name,l,r])=><View key={name} style={{gap:4}}><Text style={s.note}>{name}</Text><Text style={s.label}>{l} → <Text style={{color:c.brand}}>{r}</Text></Text></View>)}
 <Text style={s.note}>Các tiêu chí khác giữ nguyên.</Text></>
}
