import {localDate} from '../../core/i18n/vi'
import {placeName} from '../../core/places'
import type {Context} from '../../core/session/session'

export type Criteria=Context['criteria']
export const period=(x:Criteria)=>{
 const a=x.checkIn,b=x.checkOut
 if(!a||!b)return a?'Từ '+localDate(a):'Chưa chọn ngày'
 return a.slice(0,7)===b.slice(0,7)?a.slice(-2)+'–'+localDate(b).slice(0,5):localDate(a)+' – '+localDate(b)
}
export function meta(x?:Criteria|null){
 return [x?.near?.label??(x?.locationId?placeName(x.locationId):null),x?period(x):'Chưa chọn ngày',x?.guests?x.guests+' khách':null,x?.rooms?x.rooms+' phòng':null].filter(Boolean).join(' · ')
}
export const status:Record<string,string>={CONFIRMED:'Đã xác nhận đặt phòng',PENDING:'Đang chờ xác nhận',CANCELLED:'Đã hủy',REJECTED:'Đã từ chối'}
