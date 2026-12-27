import {localDate,vnd} from '../core/i18n/vi'
import {forecastFrom} from './weather'

export type TripPlace={id:string,name:string,address:string,latitude:number|null,longitude:number|null,priceMinVnd:number|null,priceMaxVnd:number|null,images:{id:string,alt:string}[]}
export type TripItem={kind:'CHECK_IN'|'CHECK_OUT'|'ATTRACTION'|'MEAL',start:string,end:string,travelMinutes:number|null,distanceKm:number|null,place:TripPlace|null,reasons:string[],notes:string[]}
export type TripDay={date:string,rainProbabilityPct:number|null,items:TripItem[]}
export type TripPlan={checkIn?:string,days:TripDay[],lodging:{hotelName:string}|null,warnings:string[],
  weather:{source:string,status?:string},costs:{lodgingVnd:number|null,extraMinVnd:number,extraMaxVnd:number,foodMinVnd?:number,foodMaxVnd?:number,unknownPrices:number,budgetTotalVnd:number|null}}
export type SavedTrip={id:string,title:string,version:number,plan:TripPlan&{label:string,checkIn:string,checkOut:string,guests:number}}
export type TripRow={id:string,title:string,label:string,checkIn:string,checkOut:string,guests:number,places:number,coverImageId:string|null}
export type TripChoice={kind:'ATTRACTION'|'MEAL',place:TripPlace}

const reasons:Record<string,string>={REQUESTED:'Bạn muốn đến',INTEREST:'Hợp sở thích',POPULAR:'Nổi tiếng',NEARBY:'Gần đó',INDOOR_RAIN:'Trong nhà, hợp ngày mưa'}
const notes:Record<string,string>={RAIN:'Có thể mưa',HOURS_UNKNOWN:'Chưa rõ giờ mở cửa',PRICE_UNKNOWN:'Chưa rõ giá vé',CLOSED_THEN:'Không mở cửa vào giờ này'}
const warnings:Record<string,string>={NO_ROOM:'Chưa có phòng hợp nhu cầu.',BUDGET_EXCEEDED:'Chi phí ước tính vượt ngân sách.',BUDGET_TIGHT:'Ngân sách hơi sát nếu chi ở mức cao.',
  WEATHER_LIMITED:'Chưa đủ dự báo thời tiết cho cả chuyến.',FEW_PLACES:'Có ngày chưa xếp được điểm tham quan.'}
/** A trip further away than the forecast is not missing data, so say when it will be there. */
export const tripWarning=(key:string,plan:TripPlan)=>key==='WEATHER_LIMITED'&&plan.weather.status==='OUT_OF_RANGE'&&plan.checkIn?
  'Còn hơn 15 ngày nên chưa có dự báo thời tiết. Từ '+localDate(forecastFrom(plan.checkIn)).slice(0,5)+' sẽ có dự báo cho chuyến này.':warnings[key]
export const moneyRange=(a:number,b:number)=>a===b?vnd(a):vnd(a)+' – '+vnd(b)
/** Food and tickets apart, and what is left of the budget at the high end. Older saved trips only have the two together. */
export function costLines({lodgingVnd,extraMinVnd,extraMaxVnd,foodMinVnd,foodMaxVnd,budgetTotalVnd}:TripPlan['costs']){
  const lines:{name:string,value:string,over?:boolean}[]=lodgingVnd===null?[]:[{name:'Tiền phòng',value:vnd(lodgingVnd)}]
  if(foodMinVnd===undefined||foodMaxVnd===undefined)lines.push({name:'Ăn uống và vé',value:moneyRange(extraMinVnd,extraMaxVnd)})
  else lines.push({name:'Ăn uống',value:moneyRange(foodMinVnd,foodMaxVnd)},{name:'Vé tham quan',value:moneyRange(extraMinVnd-foodMinVnd,extraMaxVnd-foodMaxVnd)})
  if(!budgetTotalVnd||lodgingVnd===null)return lines
  const left=budgetTotalVnd-lodgingVnd-extraMaxVnd
  return [...lines,{name:'Ngân sách',value:vnd(budgetTotalVnd)},{name:left<0?'Vượt nếu chi ở mức cao':'Còn lại nếu chi ở mức cao',value:vnd(Math.abs(left)),over:left<0}]
}
export const itemTitle=(i:TripItem,hotel?:string)=>i.kind==='CHECK_IN'?'Nhận phòng'+(hotel?' · '+hotel:''):i.kind==='CHECK_OUT'?'Trả phòng':i.kind==='MEAL'?'Ăn uống · '+i.place?.name:i.place?.name??''
export const placeCost=(p:TripPlace)=>p.priceMinVnd===null||p.priceMaxVnd===null?'':p.priceMaxVnd===0?'Miễn phí':'Khoảng '+moneyRange(p.priceMinVnd,p.priceMaxVnd)+'/người'
export const itemFacts=(i:TripItem)=>[i.travelMinutes?'Đi khoảng '+i.travelMinutes+' phút':'',i.place?placeCost(i.place):''].filter(Boolean).join(' · ')
export const itemWhy=(i:TripItem)=>i.reasons.map(r=>reasons[r]).filter(Boolean).slice(0,2).join(' · ')
export const itemCare=(i:TripItem)=>i.notes.map(r=>notes[r]).filter(Boolean).join(' · ')
export const weekday=(date:string)=>['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][new Date(date).getUTCDay()]
export const tripLines=(plan:TripPlan)=>plan.days.flatMap((d,n)=>['Ngày '+(n+1)+' · '+localDate(d.date),...d.items.map(i=>i.start+' '+itemTitle(i,plan.lodging?.hotelName))])

type Spot=Pick<TripPlace,'name'|'address'|'latitude'|'longitude'>
const point=({name,address,latitude,longitude}:Spot)=>encodeURIComponent(latitude===null||longitude===null?name+', '+address:latitude+','+longitude)
export const mapUrl=(place:Spot)=>'https://www.google.com/maps/search/?api=1&query='+point(place)
/** The whole day as one route. Google Maps takes nine stops between the first and the last. */
export function routeUrl(day:TripDay){
  const places=day.items.flatMap(i=>i.place?[point(i.place)]:[]).slice(0,11)
  if(places.length<2)return null
  const middle=places.slice(1,-1).join('%7C')
  return 'https://www.google.com/maps/dir/?api=1&origin='+places[0]+'&destination='+places.at(-1)+(middle?'&waypoints='+middle:'')
}
/** Opens Google Calendar with this step filled in. The guest saves it there. */
export function calendarUrl(date:string,item:TripItem,hotel?:string){
  const at=(time:string)=>date.replaceAll('-','')+'T'+time.replace(':','')+'00'
  const fields={action:'TEMPLATE',text:itemTitle(item,hotel),dates:at(item.start)+'/'+at(item.end),ctz:'Asia/Ho_Chi_Minh',
    location:item.place?item.place.name+', '+item.place.address:hotel??'',details:itemFacts(item)}
  return 'https://calendar.google.com/calendar/render?'+Object.entries(fields).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')
}
/** What a guest can change: the order of places in each day. Times are worked out by the server. */
export type Order=string[][]
export const orderOf=(plan:TripPlan):Order=>plan.days.map(d=>d.items.flatMap(i=>i.place?[i.place.id]:[]))
export const maxStops=12
export function moved(order:Order,day:number,index:number,step:-1|1):Order{
  const next=order.map(d=>[...d]),[id]=next[day].splice(index,1)
  next[day].splice(index+step,0,id)
  return next
}
/** Moves a place to another day, unless that day is full or already has it. */
export function toDay(order:Order,day:number,index:number,target:number):Order{
  const id=order[day][index]
  if(order[target].includes(id)||order[target].length>=maxStops)return order
  return order.map((d,n)=>n===day?d.filter((_,i)=>i!==index):n===target?[...d,id]:d)
}
