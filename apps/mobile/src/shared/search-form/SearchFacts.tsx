import {localDate,vnd} from '../../core/i18n/vi'
import {placeName} from '../../core/places'
import {FactCards} from '../ui/FactCards'
import type {Editor} from './search-form'

type Values={near?:{label:string},locationId?:string|null,label?:string,checkIn?:string|null,checkOut?:string|null,guests?:number|null,rooms?:number,budgetTotalVnd?:number|null}
/** Short enough for half a row: "15–17/01", or "30/01–02/02" across two months. */
const stay=(a?:string|null,b?:string|null)=>{
  const day=(d:string)=>localDate(d).slice(0,5)
  return !a?'Chưa chọn':!b?'Từ '+day(a):a.slice(0,7)===b.slice(0,7)?a.slice(-2)+'–'+day(b):day(a)+'–'+day(b)
}
/** The four facts of a search, the same on the home page and in the assistant. */
export function SearchFacts({value:x,open}:{value:Values,open?:(kind:Editor)=>void}){
  const place=x.near?.label??x.label??placeName(x.locationId??undefined)
  const edit=(kind:Editor)=>open&&(()=>open(kind))
  return <FactCards items={[
    {icon:'map-marker-outline',title:'Điểm đến',text:place??'Chưa chọn',filled:!!place,edit:edit('location')},
    {icon:'calendar-month-outline',title:'Ngày ở',text:stay(x.checkIn,x.checkOut),filled:!!x.checkIn&&!!x.checkOut,label:open?'Chọn ngày ở':undefined,edit:edit('dates')},
    {icon:'account-multiple-outline',title:x.rooms?'Khách và phòng':'Khách',text:x.guests?x.guests+' khách'+(x.rooms?' · '+x.rooms+' phòng':''):'Chưa chọn',filled:!!x.guests,edit:edit('people')},
    {icon:'wallet-outline',title:'Ngân sách',text:x.budgetTotalVnd?vnd(x.budgetTotalVnd):'Chưa đặt',filled:!!x.budgetTotalVnd,edit:edit('people')}]}/>
}
