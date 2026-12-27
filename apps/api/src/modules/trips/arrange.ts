import {distance} from '../catalog/geo.js'
import {clock,drive,type Item,minutes,pause,type Place,rainy,type TripDay,type TripRequest} from './scheduler.js'

export type Stop={kind:'ATTRACTION'|'MEAL',place:Place,minutes:number,outdoor:boolean}
type Hotel={latitude:number|null,longitude:number|null,checkIn:number,checkOut:number}
const DAY_END=1439
/** Gives new times to the order a guest chose. Nothing is dropped: a place that is shut at that time gets a note.
 * Undefined when a day does not fit before midnight. The first and last day keep the hotel hours. */
export function arrange(dates:string[],order:Stop[][],hotel:Hotel|null,pace:TripRequest['pace'],interests:string[],rain:Map<string,number|null>,before:ReadonlyMap<string,string[]>):TripDay[]|undefined{
  const days:TripDay[]=[]
  for(const [index,date] of dates.entries()){
    const items:Item[]=[],last=index===dates.length-1,wet=(rain.get(date)??0)>=rainy,leave=(hotel?.checkOut??720)-30
    let now=index?480:hotel?.checkIn??840,at:{latitude:number|null,longitude:number|null}|null=hotel,left=!last||!hotel,lunched=false
    const fixed=(kind:'CHECK_IN'|'CHECK_OUT',start:number,km:number|null)=>{
      items.push({kind,start:clock(start),end:clock(start+30),travelMinutes:km===null?null:drive(km),distanceKm:km,bookable:kind==='CHECK_IN',place:null,reasons:[],notes:[]})
      now=start+30;at=hotel
    }
    const checkOut=()=>{fixed('CHECK_OUT',leave,items.length?distance(at,hotel!):null);left=true}
    if(!index&&hotel)fixed('CHECK_IN',now,null)
    for(const {kind,place,minutes:length,outdoor} of order[index]){
      const plan=()=>{
        const km=distance(at,place),arrive=now+drive(km)
        // Lunch from 11:00 and dinner from 18:00. A meal put first in the morning is breakfast, one after lunch is dinner.
        const from=kind!=='MEAL'?arrive:lunched?Math.max(arrive,1080):arrive<570?arrive:arrive<660?660:arrive>840?Math.max(arrive,1080):arrive
        const open=place.openRanges?.map(r=>r.map(minutes)).find(([a,b])=>Math.max(from,a)+length<=b)
        return {km,start:open?Math.max(from,open[0]):from,shut:!!place.openRanges&&!open}
      }
      let next=plan()
      if(!left&&next.start+length+drive(distance(place,hotel!))>leave){checkOut();next=plan()}
      const {km,start,shut}=next,end=start+length
      if(end>DAY_END)return
      const reasons:string[]=(before.get(place.id)??[]).filter(r=>r==='REQUESTED'||r==='POPULAR'),notes:string[]=[]
      if(place.tags.some(t=>interests.includes(t)))reasons.push('INTEREST')
      if(km!==null&&km<=3)reasons.push('NEARBY')
      if(kind==='ATTRACTION'){
        if(wet)outdoor?notes.push('RAIN'):reasons.push('INDOOR_RAIN')
        if(!place.openRanges)notes.push('HOURS_UNKNOWN')
        if(place.priceMinVnd===null)notes.push('PRICE_UNKNOWN')
      }
      if(kind==='MEAL'&&place.priceMinVnd===null)notes.push('PRICE_UNKNOWN')
      if(shut)notes.push('CLOSED_THEN')
      items.push({kind,start:clock(start),end:clock(end),travelMinutes:km===null?null:drive(km),distanceKm:km,bookable:false,place,reasons,notes})
      now=end+pause[pace]
      if(kind==='MEAL'&&start>=660)lunched=true
      if(kind==='ATTRACTION'||place.latitude!==null)at=place
    }
    if(!left)checkOut()
    days.push({date,rainProbabilityPct:rain.get(date)??null,items})
  }
  return days
}
