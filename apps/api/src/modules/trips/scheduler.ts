import {distance} from '../catalog/geo.js'

export type TripRequest={locationId:string,checkIn:string,checkOut:string,guests:number,budgetTotalVnd:number|null,interests:string[],
  pace:'RELAXED'|'NORMAL'|'PACKED',roomId:string|null,excludeIds:string[]}
type Point={latitude:number|null,longitude:number|null}
export type Place=Point&{id:string,name:string,address:string,description:string|null,tags:string[],openRanges:string[][]|null,
  priceMinVnd:number|null,priceMaxVnd:number|null,checkedOn:string|null,sources:string[],images:{id:string,alt:string,url:string}[]}
export type Sight=Place&{outdoor:boolean,visitMinutes:number,priority:number}
export type Item={kind:'CHECK_IN'|'CHECK_OUT'|'ATTRACTION'|'MEAL',start:string,end:string,travelMinutes:number|null,distanceKm:number|null,
  bookable:boolean,place:Place|null,reasons:string[],notes:string[]}
export type TripDay={date:string,rainProbabilityPct:number|null,items:Item[]}
type Hotel=Point&{checkIn:number,checkOut:number}
const DAY=86400000
export const rainy=60
export const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const minutes=(s:string)=>+s.slice(0,2)*60+ +s.slice(3)
const iso=(n:number)=>new Date(n).toISOString().slice(0,10)

// 25 km/h in town, 40 km/h after 8 km, plus 5 minutes to park. Unknown distance reserves 20 minutes.
export const drive=(km:number|null)=>km===null?20:km<.2?5:Math.ceil((5+Math.min(km,8)/25*60+Math.max(0,km-8)/40*60)/5)*5
const perHalf={RELAXED:1,NORMAL:2,PACKED:3}
export const pause={RELAXED:30,NORMAL:15,PACKED:10}

/** Pure scheduler: same input, same plan. It only uses the places it is given. */
export function schedule(q:Pick<TripRequest,'checkIn'|'checkOut'|'interests'|'pace'>,sights:Sight[],food:Place[],hotel:Hotel|null,rain:Map<string,number|null>,wanted:ReadonlySet<string>=new Set(),drinks:ReadonlySet<string>=new Set()){
  const count=(Date.parse(q.checkOut)-Date.parse(q.checkIn))/DAY+1,used=new Set<string>(),meals:string[]=[]
  const view=({outdoor:_o,visitMinutes:_v,priority:_p,...place}:Sight):Place=>place
  return Array.from({length:count},(_,index)=>{
    const date=iso(Date.parse(q.checkIn)+index*DAY),wet=(rain.get(date)??0)>=rainy,items:Item[]=[],today:string[]=[]
    const first=index===0,last=index===count-1
    let now=first?hotel?.checkIn??840:480,at:Point|null=hotel
    const add=(kind:Item['kind'],start:number,end:number,place:Place|null,km:number|null,travel:number|null,reasons:string[]=[],notes:string[]=[])=>{
      items.push({kind,start:clock(start),end:clock(end),travelMinutes:travel,distanceKm:km,bookable:false,place,reasons,notes})
      now=end
    }
    function visit(until:number,back:boolean){
      let best:{sight:Sight,score:number,start:number,end:number,km:number|null}|undefined
      for(const sight of sights){
        if(used.has(sight.id))continue
        const km=distance(at,sight),arrive=now+drive(km)
        // Unknown hours only get daytime visits.
        for(const [open,close] of (sight.openRanges??[['08:00','17:00']]).map(r=>r.map(minutes))){
          const start=Math.max(arrive,open),end=start+sight.visitMinutes
          if(start-arrive>45||end>close||end+(back?drive(distance(sight,hotel??sight)):0)>until)continue
          const liked=sight.tags.filter(t=>q.interests.includes(t)).length
          const score=sight.priority+(wanted.has(sight.id)?6:0)+(liked?3+(liked-1):0)-(km??8)*.15-(sight.openRanges?0:.5)-(start-arrive)/30+
            (wet?sight.outdoor?-3:1.5:0)-(today.includes(sight.tags[0])?1.5:0)
          if(score>0&&(!best||score>best.score||score===best.score&&sight.id<best.sight.id))best={sight,score,start,end,km}
          break
        }
      }
      if(!best)return false
      const {sight,start,end,km}=best,reasons:string[]=[],notes:string[]=[]
      if(wanted.has(sight.id))reasons.push('REQUESTED')
      if(sight.tags.some(t=>q.interests.includes(t)))reasons.push('INTEREST')
      if(sight.priority>=5)reasons.push('POPULAR')
      if(km!==null&&km<=3)reasons.push('NEARBY')
      if(wet)sight.outdoor?notes.push('RAIN'):reasons.push('INDOOR_RAIN')
      if(!sight.openRanges)notes.push('HOURS_UNKNOWN')
      if(sight.priceMinVnd===null)notes.push('PRICE_UNKNOWN')
      used.add(sight.id);today.push(sight.tags[0])
      add('ATTRACTION',start,end,view(sight),km,km===null?null:drive(km),reasons,notes)
      now+=pause[q.pace];at=sight
      return true
    }
    function eat(from:number,latest:number){
      let best:{place:Place,score:number,start:number,km:number|null}|undefined
      for(const place of food){
        if(drinks.has(place.id))continue
        const km=distance(at,place),start=Math.max(now+drive(km),from)
        if(start>latest||place.openRanges&&!place.openRanges.some(([open,close])=>start>=minutes(open)&&start+60<=minutes(close)))continue
        const score=(km??4)+meals.filter(id=>id===place.id).length*5-(wanted.has(place.id)&&!meals.includes(place.id)?100:0)
        if(!best||score<best.score||score===best.score&&place.id<best.place.id)best={place,score,start,km}
      }
      if(!best)return
      const {place,start,km}=best
      meals.push(place.id)
      add('MEAL',start,start+60,place,km,km===null?null:drive(km),[...(wanted.has(place.id)?['REQUESTED']:[]),...(km!==null&&km<=3?['NEARBY']:[])],place.priceMinVnd===null?['PRICE_UNKNOWN']:[])
      now+=pause[q.pace]
      if(place.latitude!==null)at=place
    }
    // A café is a break of its own, and only for a guest who asked for one. It never stands in for a meal.
    function drink(){
      const place=food.find(p=>drinks.has(p.id)&&wanted.has(p.id)&&!meals.includes(p.id))
      if(!place)return
      const km=distance(at,place),open=(place.openRanges??[['08:00','21:00']]).map(r=>r.map(minutes)).find(([a,b])=>Math.max(now+drive(km),a!)+45<=b!)
      if(!open)return
      const start=Math.max(now+drive(km),open[0]!)
      if(start>1140)return
      meals.push(place.id)
      add('MEAL',start,start+45,place,km,km===null?null:drive(km),['REQUESTED',...(km!==null&&km<=3?['NEARBY']:[])],place.priceMinVnd===null?['PRICE_UNKNOWN']:[])
      now+=pause[q.pace]
      if(place.latitude!==null)at=place
    }
    const visits=(until:number,back=false)=>{for(let n=0;n<perHalf[q.pace]&&visit(until,back);n++);}
    if(first){
      if(hotel)add('CHECK_IN',now,now+30,null,null,null)
      drink();visits(1110);eat(1080,1200)
    }else if(last){
      const leave=(hotel?.checkOut??720)-30
      visits(leave,true)
      if(hotel){const km=items.length?distance(at,hotel):null;now=Math.max(now,leave);add('CHECK_OUT',leave,leave+30,null,km,km===null?null:drive(km));at=hotel}
      eat(Math.max(660,now),840)
    }else{visits(765);eat(660,840);drink();visits(1110);eat(1080,1200)}
    return {date,rainProbabilityPct:rain.get(date)??null,items}
  })
}
