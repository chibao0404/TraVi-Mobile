import {distance} from '../../catalog/geo.js'
import type {ComboCard} from '../../catalog/combos.js'
import {seaMiss,seaOf,seaReason} from './sea-view.js'
import {outside} from './distance-wish.js'
import {facilityLabel,listed} from './facilities.js'
import {share,type Taste} from '../../home/guest-taste.js'
import type {RoomWish} from './room-reader.js'

export type Card=ComboCard
export type Spot={name:string,latitude:number|null,longitude:number|null,facilities?:string[],stars?:number|null,/** The city centre, where the measured road distance counts. */centre?:boolean}
export type Fit={card:Card,reasons:string[],misses:string[],score:number,km:number|null,place:number}
export const labels:Record<string,string>={wifi:'Wi-Fi',desk:'bàn làm việc',double_bed:'giường đôi',single_bed:'giường đơn',large_window:'cửa sổ lớn',
  wood_material:'chất liệu gỗ',minimalist_style:'phong cách tối giản'}
const nearKm=3
/** Beyond this road distance a hotel counts as away from the centre. */
const farKm=3
/** Natural sights and the centre of the city, for wishes about the surroundings. */
export type Around={nature:Spot[],centre:Spot}
export const has=(card:Card,key:string)=>card.room.attributes.find(a=>a.attribute===key)?.value===true
const nightly=(card:Card)=>card.price.totalVnd/card.price.nights.length

/** The guest's own history. It only breaks ties between rooms that answer the message equally well. */
export function tasteFit(card:Card,taste:Taste){
  const reasons:string[]=[],liked=[...taste.wants.keys()].filter(k=>labels[k]&&has(card,k)).sort((a,b)=>share(taste.wants,b)-share(taste.wants,a)||a.localeCompare(b))
  let score=2*liked.reduce((n,k)=>n+share(taste.wants,k),0)/Math.max(1,taste.wants.size)
  if(taste.saved.has(card.room.hotelId)){score+=1;reasons.push('Bạn đã lưu nơi này')}
  // Every hotel has Wi-Fi, so naming it says nothing.
  const telling=liked.find(k=>k!=='wifi')
  if(telling)reasons.push('Có '+labels[telling]+' như bạn hay tìm')
  if(taste.budget!==undefined){
    if(nightly(card)<=taste.budget){score+=1;reasons.push('Vừa mức giá bạn hay chọn')}
    else score-=Math.min(1,nightly(card)/taste.budget-1)
  }
  if(taste.booked.has(card.room.hotelId))score-=.5
  return {score,reasons}
}
/** The road distance the hotel page shows, or the estimate for other places. */
export const awayFrom=(card:Card,from:Spot,spot:Spot)=>(from.centre?card.distanceToCenterKm:null)??distance(from,spot)
/** Checks every room against the message first, then the guest's history, then price. Facts come from the catalog. */
export function fitRooms(cards:Card[],wish:RoomWish,taste:Taste,spots:Map<string,Spot>,near:Spot|null,around?:Around):Fit[]{
  const rated=cards.map(card=>{
    const reasons:string[]=[],misses:string[]=[],spot=spots.get(card.room.hotelId),km=near&&spot?awayFrom(card,near,spot):null
    const say=(name:string,n:number)=>'Cách '+name+' khoảng '+n.toLocaleString('vi-VN')+' km',{nature,far}=wish.area??{}
    let place=0
    if(near){
      if(km===null)misses.push('Chưa có vị trí để đo khoảng cách')
      else ((wish.band?!outside(wish.band,km):km<=nearKm)?reasons:misses).push('Cách '+near.name+' khoảng '+km.toLocaleString('vi-VN')+' km')
    }
    if(around&&(nature||far)){
      const green=nature&&spot?around.nature.flatMap(x=>{const n=distance(x,spot);return n===null?[]:[{name:x.name,n}]}).sort((a,b)=>a.n-b.n)[0]:undefined
      const out=spot?awayFrom(card,{...around.centre,centre:true},spot):null
      if(out===null)misses.push('Chưa có vị trí để đo khoảng cách')
      else{
        if(green)(green.n<=nearKm?reasons:misses).push(say(green.name,green.n))
        if(far)(out>=farKm?reasons:misses).push(say('trung tâm',out))
      }
      place=out===null?999:(green?.n??0)-(far?out:0)
    }
    if(wish.stars){
      const n=spot?.stars??0,ok=wish.stars.exact?n===wish.stars.min:n>=wish.stars.min
      ok?reasons.push('Khách sạn '+n+' sao'):misses.push(n?'Khách sạn '+n+' sao':'Chưa có thông tin hạng sao')
    }
    if(wish.sea){const view=seaOf(card);view?reasons.push(seaReason[view]):misses.push(seaMiss)}
    for(const key of wish.facilities??[]){
      const name=listed(spot?.facilities??[],key)
      name?reasons.push(/^(gần|giáp)/i.test(name)?name:'Có '+name[0].toLowerCase()+name.slice(1)):misses.push('Chưa xác nhận '+(key==='beach'?'':'có ')+facilityLabel(key))
    }
    for(const key of wish.amenities)has(card,key)?reasons.push('Có '+labels[key]):misses.push('Chưa xác nhận có '+labels[key])
    if(wish.cancellable)card.room.policy.cancelConfirmed?reasons.push('Hủy được trước ngày nhận phòng'):misses.push('Không hủy được sau khi xác nhận')
    if(wish.capVnd!==null&&(wish.capPer==='NIGHT'?nightly(card):card.price.totalVnd)>wish.capVnd)misses.push('Cao hơn mức giá bạn muốn')
    if(wish.floorVnd&&(wish.capPer==='NIGHT'?nightly(card):card.price.totalVnd)<wish.floorVnd)misses.push('Thấp hơn mức giá bạn muốn')
    const own=tasteFit(card,taste)
    return {card,reasons:[...reasons,...own.reasons],misses,km,place,score:own.score+card.matched.length}
  })
  // Inside the asked distance every hotel is equally near. Outside it the closest to that distance comes first.
  const far=(x:Fit)=>x.km===null?999:wish.band?outside(wish.band,x.km):x.km
  return rated.sort((a,b)=>a.misses.length-b.misses.length||(wish.cheapest?a.card.price.totalVnd-b.card.price.totalVnd:wish.best?(spots.get(b.card.room.hotelId)?.stars??0)-(spots.get(a.card.room.hotelId)?.stars??0)||nightly(b.card)-nightly(a.card):near?far(a)-far(b):0)||a.place-b.place||
    b.score-a.score||a.card.price.totalVnd-b.card.price.totalVnd||a.card.room.id.localeCompare(b.card.room.id))
}
