import type {Location,Prisma,PrismaClient} from '@prisma/client'
import {matches,schemas} from '../../../core/contract.js'
import {inCity} from '../../catalog/criteria.js'
import {publishAds,sponsor} from '../../ads/ads.service.js'
import {facilityLabel,listed} from './facilities.js'
import {center} from '../../catalog/geo.js'
import {guestTaste} from '../../home/guest-taste.js'
import {privateText} from '../intent/intent.js'
import {canonical,normalize} from '../intent/language.js'
import {valid} from '../model/json-schema.js'
import {FixtureModel} from '../model/model-gateway.js'
import {alreadyApplied} from './applied.js'
import {noHotelsAt,unlistedPlace} from './elsewhere.js'
import {cityIn,districtIn,goesTo,nearWords} from './city-words.js'
import {earlier,meant} from './history.js'
import {seaOf} from './sea-view.js'
import {keepCards,moveNeeds,offerCards} from './card-answer.js'
import {aboutHotels,cardFit} from './highlights.js'
import {bandText,outside,somewhere} from './distance-wish.js'
import {awayFrom,type Card,fitRooms,labels,type Spot} from './room-fit.js'
import {badCount,noRooms,roomCount,roomsFor} from './room-count.js'
import {CENTRE,findHotel,type Lists,type ReadAsk,type Understood} from './reading.js'
import {centre,freeText,type Gone,goneIn,mergeWish,readRoom,type RoomAsk,roomSchema,roomText,type RoomWish,withWords} from './room-reader.js'
import {familyOf,guestsBy,namedDay,perRoom,plusDays,startsOver,talksDate} from './stay-words.js'
import {parts,says,spoken} from './trip-reader.js'

type Tx=Prisma.TransactionClient
/** Kept with the answer for follow-ups. Removed before the answer reaches the app. */
type Finder={wish:RoomWish,shown:string[],nearId:string|null,hotelIds:string[]}
/** What the guest asked for before TraVi said it has no hotel there. The next message can name a city and keep the rest. */
type Held={wish:RoomWish}
type Turn={id:string,ownerId:string,contextId:string,revision:number,text:string,criteria:any}
type Deps={db:PrismaClient,model:FixtureModel,search:()=>Promise<{items:Card[],resultSetId:string}>,
  phase:(stage:string,publish?:(tx:Tx)=>Promise<void>)=>Promise<unknown>}
const DAY=86400000,cards=3
const vnd=(n:number)=>n.toLocaleString('vi-VN')+' ₫',short=(d:string)=>d.slice(8)+'/'+d.slice(5,7)

/** True when the newest suggestion was a list of hotels and not an itinerary, so "thêm" continues that list. */
export async function listedLast(db:PrismaClient,ownerId:string,contextId:string){
  const rows=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:4,select:{validatedResponse:true}})
  const last=rows.map(r=>r.validatedResponse as {finder?:Finder,trip?:unknown}|null).find(r=>r?.finder||r?.trip)
  return !!last?.finder
}
/** A beach, a street or a market lies inside some city, so its name does not say TraVi has no hotel there. */
const spotName=/^(?:bien|bai|duong|pho|quan|phuong|cho|cau|nui|thac|chua|den|trung tam|san bay|ga)\b/
/** A model may put a place it does not find in the list under another field. It is a name from the message, not a broken answer. */
function lostPlace(answer:any,text:string){
  if(!answer||typeof answer!=='object')return
  const stray=(x:unknown):x is string=>typeof x==='string'&&!/^[a-z]\d{1,3}$/.test(x)&&normalize(text).includes(normalize(x))
  if(stray(answer.city)){answer.elsewhere??=answer.city;answer.city=null}
  if(stray(answer.near)){
    // A street or a beach is only a spot TraVi cannot measure from.
    if(Array.isArray(answer.missing)&&answer.near!==answer.elsewhere)answer.missing=[...answer.missing,answer.near].slice(0,6)
    answer.near=null
  }
}
/** Reads the message against the catalog's own names. Returns null when another path should answer. */
export async function openRooms(db:PrismaClient,{id,ownerId,contextId,text,criteria:c}:Turn,open=false){
  const place=c.locationId?await db.location.findUnique({where:{id:c.locationId}}):null
  if(!place)return null
  const where={locationId:place.id},spot={id:true,name:true,latitude:true,longitude:true} as const
  const sights=(await db.attraction.findMany({where:{...where,active:true},select:{...spot,tags:true},orderBy:[{priority:'desc'},{id:'asc'}],take:30})).filter(x=>!privateText(x.name))
  const hotels=(await db.hotel.findMany({where:{...where,roomType:{some:{active:true}}},select:{...spot,facilities:true,stars:true},orderBy:{id:'asc'},take:60})).filter(x=>!privateText(x.name))
  const cities=await db.location.findMany({select:{id:true,label:true},orderBy:{id:'asc'},take:100})
  const names=await db.roomType.findMany({where:{active:true,hotel:where},select:{name:true},take:100})
  // A comparison or a price watch in between does not end the search the guest was refining.
  const recent=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:12,select:{validatedResponse:true,promptVersion:true}})
  const held=(recent[0]?.validatedResponse as {held?:Held}|null)?.held??null
  // A question or a change of dates in between does not end it either. A search that names a city starts a new one.
  const plain=normalize(text),fresh=startsOver(text)||/\b(?:tim|khach san|ks|hotel|resort|phong)\b/.test(plain)&&!/\b(?:doi|chuyen|van|nhu cu)\b/.test(plain)&&cities.some(x=>x.id!==place.id&&cityIn(text,x.label)>=0||x.id===place.id&&cityIn(text,x.label)>=0)
  const previous=fresh?null:recent.map(x=>(x.validatedResponse as {finder?:Finder}|null)?.finder).find(Boolean)??null
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:place.timezone}).format(Date.now())
  const tag=(prefix:string,list:string[])=>list.map((name,i)=>({alias:prefix+(i+1),name}))
  const request:RoomAsk={version:'room-v1',today,text,current:{city:place.label,checkIn:c.checkIn,checkOut:c.checkOut,guests:c.guests},hasResults:!!previous,
    places:tag('p',sights.map(x=>x.name)),hotels:tag('h',hotels.map(x=>x.name)),cities:tag('t',cities.map(x=>x.label))}
  // Looked up before the model reads the message, so it does not have to guess where the place belongs.
  const absent=unlistedPlace(text,cities.map(x=>x.label))
  if(absent)request.notInData=absent
  const history=await earlier(db,{id,ownerId,contextId},request)
  if(history.length)request.history=history
  // open: a real model reads free wording that the keyword rules would turn away.
  const rooms=names.map(x=>x.name),counted=roomCount(text,c.rooms??1)!==null&&!/\b(?:dat|giu|chot|huy) (?:phong|don)\b|\bso sanh\b/.test(normalize(text))
  // "Tìm ở Vũng Tàu" answers the question where else to look.
  const moved=!!held&&cities.some(x=>normalize(text).includes(normalize(x.label.split(' - ')[0])))
  // Short words about people, dates or price are about the stay even when no room is named.
  const stay=open&&(familyOf(text)!==null||guestsBy(text)!==null||namedDay(text,today)!==null)&&!/\b(?:thoi tiet|lich trinh)\b/.test(normalize(text))
  return moved||stay||counted||open&&freeText(request,rooms)||roomText(request,readRoom(request),rooms)?{request,place,sights,hotels,cities,previous,held,today}:null
}
type Open={request:RoomAsk,place:Location,sights:Sight[],hotels:House[],cities:{id:string,label:string}[],previous:Finder|null,held:Held|null,today:string,read?:Understood}
type Sight={id:string,name:string,latitude:number|null,longitude:number|null,tags:string[]}
type House={id:string,name:string,latitude:number|null,longitude:number|null,facilities:string[],stars:number|null}
/** The same lists for a message the model has read. It says itself whether this search goes on or starts anew. */
export async function openRead(db:PrismaClient,{ownerId,contextId,text,criteria:c}:Turn,read:Understood,ask:ReadAsk,lists:Lists):Promise<Open|null>{
  const place=c.locationId?await db.location.findUnique({where:{id:c.locationId}}):null
  if(!place)return null
  const spot={id:true,name:true,latitude:true,longitude:true} as const,order=<T extends {id:string}>(rows:T[],ids:{id:string}[])=>ids.flatMap(x=>rows.find(r=>r.id===x.id)??[])
  const sights=order(await db.attraction.findMany({where:{id:{in:lists.places.map(x=>x.id)}},select:{...spot,tags:true}}),lists.places)
  const hotels=order(await db.hotel.findMany({where:{id:{in:lists.hotels.map(x=>x.id)}},select:{...spot,facilities:true,stars:true}}),lists.hotels)
  const recent=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:12,select:{validatedResponse:true}})
  const request:RoomAsk={version:'room-v1',today:ask.today,text,current:{city:place.label,checkIn:c.checkIn,checkOut:c.checkOut,guests:c.guests},hasResults:ask.hasResults,places:sights.map((x,i)=>({alias:'p'+(i+1),name:x.name})),hotels:ask.hotels,cities:ask.cities}
  return {request,place,sights,hotels,cities:lists.cities,today:ask.today,read,held:(recent[0]?.validatedResponse as {held?:Held}|null)?.held??null,
    previous:read.new_search?null:recent.map(x=>(x.validatedResponse as {finder?:Finder}|null)?.finder).find(Boolean)??null}
}
/** The structure as wishes for the search, or a question when it cannot be searched yet. Fields are copied, words are not read again. */
async function wishFrom(db:PrismaClient,read:Understood,{place,sights,hotels,cities,today,held}:Open,c:any,applied:boolean):Promise<{ask:string,held?:Held}|{wish:RoomWish,count:number|null}>{
  const {stay,guests:g,rooms,price,location:l,wants:w}=read,alias=(prefix:string,rows:{id:string}[],id:string|undefined)=>{const i=rows.findIndex(x=>x.id===id);return i<0?null:prefix+(i+1)}
  const people=g.total??(g.change!==null&&c.guests?c.guests+g.change:null)
  if(!applied&&people!==null&&people<1)return {ask:'Cần ít nhất 1 khách để tìm phòng. Bạn đi mấy người?'}
  if(!applied&&people!==null&&people>20)return {ask:'Mỗi lần tìm và đặt tối đa 20 khách. Nhóm đông hơn, bạn chia thành nhiều đơn nhé.'}
  // A hotel outside this city moves the search to its city. One that TraVi does not have is said so.
  const far=!read.hotelIds.length&&read.unknown_hotels[0]?await findHotel(db,read.unknown_hotels[0]):null
  if(read.unknown_hotels.length&&!read.hotelIds.length&&!far)return {ask:'TraVi không có khách sạn nào tên "'+read.unknown_hotels[0]+'"'+(normalize(read.unknown_hotels[0]).includes(normalize(place.label))?'':' ở '+(cities.find(x=>x.id===read.cityIds[0])?.label??place.label))+'. Bạn kiểm tra lại tên, hoặc nhắn nhu cầu để mình tìm nơi khác nhé.'}
  const to=far?far.locationId:read.cityIds.length===1?read.cityIds[0]:undefined,min=l.min_m===null?null:l.min_m/1000,max=l.max_m===null?null:l.max_m/1000,band=min!==null||max!==null
  const longer=stay.extra_nights!==null&&c.checkIn&&c.checkOut?Math.round((Date.parse(c.checkOut)-Date.parse(c.checkIn))/DAY)+stay.extra_nights:null
  const wish:RoomWish={version:'room-v1',intent:read.intent==='CANCEL_POLICY'?'CANCEL_POLICY':'FIND',city:to&&to!==place.id?alias('t',cities,to):null,elsewhere:null,
    near:read.nearId===CENTRE?centre:alias('p',sights,read.nearId??undefined),hotels:read.hotelIds.flatMap(id=>alias('h',hotels,id)??[]),amenities:w.amenities,missing:w.unsupported,
    capVnd:price.no_limit?null:price.max_vnd,capPer:price.per??'NIGHT',cheapest:read.sort==='CHEAPEST',cancellable:w.cancellable||read.intent==='CANCEL_POLICY',another:read.exclude_shown,
    checkIn:stay.check_in,checkOut:stay.check_out,nights:stay.check_out?null:stay.nights??(longer!==null&&longer>0?longer:null),guests:people,
    ...(l.nature||l.away_from_centre?{area:{nature:l.nature,far:l.away_from_centre}}:{}),...(w.facilities.length?{facilities:w.facilities}:{}),...(w.stars?{stars:{min:w.stars,exact:!w.stars_or_better}}:{}),
    ...(band?{band:{min,max}}:{}),...(w.sea_view?{sea:true}:{}),...(price.min_vnd&&!price.no_limit?{floorVnd:price.min_vnd}:{}),...(read.sort==='BEST'?{best:true}:{}),...(price.no_limit?{freePrice:true}:{})}
  if(applied)return {wish,count:null}
  if(read.destination.unlisted&&!read.cityIds.length)return {ask:noHotelsAt(read.destination.unlisted),held:{wish}}
  if(stay.unclear&&!wish.checkIn&&!wish.checkOut&&wish.nights===null)return {ask:'Mình chưa rõ ngày bạn muốn ở. Bạn nhắn ngày nhận và trả phòng, ví dụ "'+short(plusDays(today,14))+' đến '+short(plusDays(today,16))+'" nhé.',held:{wish}}
  // Two cities need a choice. Taking one of them silently would hide the other.
  if(read.cityIds.length>1){
    const old=held?.wish,dated=wish.checkIn||!old?wish:{...wish,checkIn:old.checkIn,checkOut:old.checkOut,nights:old.nights,guests:wish.guests??old.guests}
    return {ask:'Mình tìm từng nơi một nhé. Bạn muốn xem '+read.cityIds.map(id=>cities.find(x=>x.id===id)!.label).join(' hay ')+' trước?',held:{wish:dated}}
  }
  const size=people??c.guests
  return {wish,count:rooms.total??(rooms.change!==null?(c.rooms??1)+rooms.change:g.per_room&&size?Math.ceil(size/g.per_room):null)}
}
/** Understand the message, add what the guest already told TraVi, then search and explain each suggestion. */
export async function answerRooms(t:Turn,open:Open,{db,model,search,phase}:Deps){
  const {id,ownerId,contextId,revision,text,criteria:c}=t,{request,place,sights,hotels,cities,previous,held,today,read}=open
  const out:any={turnId:id,contextRevision:revision,status:'ANSWER',summary:'',evidenceRefs:[],roomCards:[],resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]}
  const publish=(work?:(tx:Tx)=>Promise<void>)=>phase('DONE',async tx=>{
    await work?.(tx)
    const {count}=await tx.conversationTurn.updateMany({where:{id,state:'PROCESSING',leaseUntil:{gt:new Date()}},data:{validatedResponse:JSON.parse(JSON.stringify(out)),promptVersion:'room-v1',state:'COMPLETED',stage:'DONE'}})
    if(!count)throw Error('expired')
  })
  const again=()=>out.actions.push({type:'ASK_ASSISTANT',resourceId:id,label:'Tìm phòng'})
  const ask=(summary:string,retry=false)=>{out.status='NEEDS_INPUT';out.summary=summary;if(retry)again();return publish()}

  const applied=await alreadyApplied(db,t),gone:Gone=read?{facilities:read.drops.facilities,amenities:read.drops.amenities,sea:read.drops.sea_view,near:read.drops.near,price:read.drops.price,stars:read.drops.stars,unit:read.price.per!==null}:goneIn(text)
  let wish!:RoomWish,count:number|null=null
  // 1. The message. A real model already put it into a structure. The words are read here only when there is none.
  if(read){
    if(!await phase('RETRIEVING'))return
    const said=await wishFrom(db,read,open,c,applied)
    if('ask' in said){if(said.held)out.held=said.held;return ask(said.ask)}
    ({wish,count}=said)
  }else{
    // Larger than one booking can hold: say so instead of searching for the old number of guests.
    if([...canonical(text).matchAll(/\b(\d{1,6}) ?(?:khach|nguoi)\b/g)].some(m=>+m[1]>20))return ask('Mỗi lần tìm và đặt tối đa 20 khách. Nhóm đông hơn, bạn chia thành nhiều đơn nhé.')

    let stranger:string|undefined,local=!model.live||!!model.read
    try{
      const answer:any=await model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'))
      // A model sometimes copies the name out of the conversation instead of its alias. The name is known, so it is looked up.
      const alias=(list:{alias:string,name:string}[],x:unknown)=>{
        const near=typeof x==='string'&&x.length>3?list.filter(n=>normalize(n.name).includes(normalize(x))):[]
        return list.find(n=>n.name===x)?.alias??(near.length===1?near[0].alias:x)
      }
      if(answer&&Array.isArray(answer.hotels))Object.assign(answer,{hotels:answer.hotels.map((x:unknown)=>alias(request.hotels,x)),near:alias(request.places,answer.near),city:alias(request.cities,answer.city)})
      // The model may write a city by its name. The catalog knows which one that is.
      const town=answer&&typeof answer.elsewhere==='string'?cities.findIndex(x=>cityIn(answer.elsewhere,x.label)>=0):-1
      if(town>=0&&!answer.city)Object.assign(answer,{city:request.cities[town].alias,elsewhere:null})
      lostPlace(answer,text)
      if(answer&&Array.isArray(answer.hotels)){
        stranger=answer.hotels.find((x:unknown):x is string=>typeof x==='string'&&!/^h\d{1,3}$/.test(x)&&normalize(text).includes(normalize(x)))
        answer.hotels=answer.hotels.filter((x:unknown)=>typeof x==='string'&&/^h\d{1,3}$/.test(x))
      }
      if(!valid(roomSchema,answer))throw Error('INVALID_ROOM_WISH')
      const said=(list:{name:string}[],alias:string|null)=>meant(text,request.history,list[Number(alias?.slice(1))-1]?.name)
      wish={...answer as RoomWish,hotels:answer.hotels.filter((h:string)=>said(hotels,h)),near:answer.near===centre||said(sights,answer.near)?answer.near:null}
    }catch{
      wish=readRoom(request);local=true
      out.warnings.push('Đang dùng bộ đọc yêu cầu cơ bản.')
    }
    wish=withWords(wish,request)
    if(!await phase('RETRIEVING'))return
    // Numbers count only when the message has some, so a model cannot invent them.
    const said=spoken(text)
    wish={...wish,...(said.date?{}:{checkIn:null,checkOut:null,nights:null}),...(said.people?{}:{guests:null}),...(said.number?{}:{capVnd:null})}
    if(wish.intent==='CANCEL_POLICY')wish.cancellable=true
    if(/\b(?:0|khong) (?:khach|nguoi)\b/.test(canonical(text))&&/\bcho (?:0|khong) /.test(canonical(text)))return ask('Cần ít nhất 1 khách để tìm phòng. Bạn đi mấy người?')
    // Words the server did not find in the message are not repeated back to the guest.
    wish.missing=wish.missing.filter(x=>normalize(text).includes(normalize(x))||x==='vị trí hiện tại của bạn'||x===somewhere)
    if(applied&&wish.intent==='UNKNOWN')wish.intent='FIND'
    // A hotel TraVi does not have is said so. Other hotels would look like an answer about it.
    if(stranger&&!wish.hotels.length&&!wish.city&&!privateText(stranger))return ask('TraVi không có khách sạn nào tên "'+stranger+'"'+(normalize(stranger).includes(normalize(place.label))?'':' ở '+place.label)+'. Bạn kiểm tra lại tên, hoặc nhắn nhu cầu để mình tìm nơi khác nhé.')
    // Places are read by the model. The rules below stand in for it only when it did not answer.
    const beside=!local||wish.near||wish.band||wish.elsewhere||wish.hotels.length?undefined:nearWords(text)
    if(beside){
      const at=sights.findIndex(x=>[normalize(x.name),...parts(x.name)].some(n=>normalize(beside)===n))
      wish=at>=0?{...wish,near:request.places[at].alias,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent}:
        {...wish,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,missing:[...wish.missing.filter(x=>!normalize(x).includes(normalize(beside))&&!normalize(beside).includes(normalize(x).replace(/^gan /,''))),'gần '+beside].slice(0,6)}
    }
    if(local&&!applied&&!wish.hotels.length&&(!wish.city||cities[Number(wish.city.slice(1))-1]?.label===place.label)){
      const to=goesTo(text,cities.map(x=>x.label).filter(x=>x!==place.label)),at=cities.findIndex(x=>x.label===to)
      if(at>=0)wish={...wish,city:request.cities[at].alias,elsewhere:null,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent}
    }
    const district=local?districtIn(text):undefined
    if(district&&!wish.near&&!wish.missing.some(x=>normalize(x).includes(normalize(district))))wish={...wish,missing:[...wish.missing,district].slice(0,6),intent:wish.intent==='UNKNOWN'?'FIND':wish.intent}
    if(!applied){
      if(perRoom(text)!==null&&!/\b(?:nhom|doan|tong|minh co|cho) \d+ (?:khach|nguoi)\b/.test(canonical(text)))wish={...wish,guests:null,intent:'FIND'}
      const more=guestsBy(text),family=familyOf(text),day=wish.checkIn?null:namedDay(text,today)
      const guests=more!==null&&c.guests?c.guests+more:family??wish.guests
      if(guests!==null&&(guests>20||guests<1))return ask(guests<1?'Cần ít nhất 1 khách để tìm phòng. Bạn đi mấy người?':'Mỗi lần tìm và đặt tối đa 20 khách. Nhóm đông hơn, bạn chia thành nhiều đơn nhé.')
      if(guests!==wish.guests||day)wish={...wish,guests,...(day?{checkIn:day,...(wish.nights===null&&/\b(?:dem|toi|hom) nay\b/.test(canonical(text))?{nights:1}:{})}:{}),intent:wish.intent==='UNKNOWN'?'FIND':wish.intent}
      // Searching the old dates would answer another question.
      if(!wish.checkIn&&!wish.checkOut&&wish.nights===null&&talksDate(text)){
        out.held={wish} satisfies Held
        return ask('Mình chưa rõ ngày bạn muốn ở. Bạn nhắn ngày nhận và trả phòng, ví dụ "'+short(plusDays(today,14))+' đến '+short(plusDays(today,16))+'" nhé.')
      }
      // Two cities in one question need a choice. Taking one of them silently would hide the other.
      const both=cities.flatMap(x=>{const at=cityIn(text,x.label);return at<0?[]:[{label:x.label,at}]}).sort((a,b)=>a.at-b.at)
      if(both.length===2&&!wish.hotels.length&&/\b(?:hay|hoac|so voi|va|roi)\b/.test(normalize(text))){
        // The dates and wishes said here stay for the answer "ở Hội An đi".
        const old=held?.wish,dated=wish.checkIn||!old?wish:{...wish,checkIn:old.checkIn,checkOut:old.checkOut,nights:old.nights,guests:wish.guests??old.guests}
        out.held={wish:{...dated,city:null}} satisfies Held
        return ask('Mình tìm từng nơi một nhé. Bạn muốn xem '+both[0].label+' hay '+both[1].label+' trước?')
      }
    }
    const each=applied?null:perRoom(text),people=wish.guests??c.guests
    count=applied?null:each&&people?Math.max(1,Math.ceil(people/each)):roomCount(text,c.rooms??1)
    // No hotel in the place the guest named: say so. Searching the current city would answer another question.
    const inData=(name:string)=>[...cities.map(x=>x.label),...sights.map(x=>x.name),...hotels.map(x=>x.name)].some(x=>normalize(x).includes(normalize(name)))
    const lost=wish.city||wish.hotels.length?null:unlistedPlace(text,cities.map(x=>x.label))??(wish.elsewhere&&normalize(text).includes(normalize(wish.elsewhere))&&!privateText(wish.elsewhere)&&!inData(wish.elsewhere)&&!spotName.test(normalize(wish.elsewhere))?wish.elsewhere:null)
    if(!lost&&wish.elsewhere&&!inData(wish.elsewhere)&&normalize(text).includes(normalize(wish.elsewhere))&&!wish.missing.some(x=>normalize(x).includes(normalize(wish.elsewhere!))))wish={...wish,missing:[...wish.missing,wish.elsewhere].slice(0,6)}
    if(lost){
      out.held={wish:{...wish,elsewhere:null,near:null,missing:wish.missing.filter(x=>normalize(x)!==normalize(lost))}} satisfies Held
      return ask(noHotelsAt(lost))
    }
  }
  if(held&&(wish.city||wish.checkIn||applied||read&&read.cityIds.length===1||!read&&normalize(text).includes(normalize(place.label.split(' - ')[0])))){
    const own=!!(wish.checkIn||wish.checkOut||wish.nights),from=own?wish:held.wish
    wish={...mergeWish(held.wish,wish,gone),checkIn:from.checkIn,checkOut:from.checkOut,nights:from.nights,guests:wish.guests??held.wish.guests,missing:[...new Set([...held.wish.missing,...wish.missing])].slice(0,6)}
    // The app sends the message again after the city changed. The rest must still be known then.
    out.held=held
  }
  if(!read&&wish.intent==='UNKNOWN'&&(count!==null||applied&&roomCount(text,1)!==null))wish.intent='FIND'
  if(wish.intent==='UNKNOWN')return ask('Mình chưa có thông tin để trả lời câu này. Mình giúp được: tìm và so sánh phòng, lên lịch trình, thời tiết kỳ ở và đơn đã đặt.')
  // "Có bữa sáng không?" after a list only asks for a fact. Listing the same hotels again would not answer it.
  if(!read&&!applied&&previous&&wish.missing.length&&(/\b(?:khong|ko|hong)[?.! ]*$|\?/.test(canonical(text)))&&!/\b(?:tim|loc|goi y|khach san nao|phong nao|cho nao|cai nao)\b/.test(canonical(text))&&!wish.city&&!wish.checkIn&&!wish.guests&&!wish.near&&!wish.hotels.length&&!wish.amenities.length&&!wish.facilities?.length&&!wish.stars&&!wish.band&&!wish.sea&&!wish.area&&wish.capVnd===null&&!wish.cheapest&&!wish.another)
    return ask('TraVi chưa có dữ liệu về '+wish.missing.map(x=>x.replace(/^gần (?!biển)/i,'khoảng cách tới ')).join(', ')+' nên mình không khẳng định được. Bạn có thể hỏi khách sạn sau khi đặt, bằng cách nhắn "gặp nhân viên" trong đơn.')
  if(applied)wish={...wish,city:null,checkIn:null,checkOut:null,nights:null,guests:null}
  const city=cities[Number(wish.city?.slice(1))-1]
  const next={...inCity(c,city?.id??c.locationId),...roomsFor(count,c.rooms,wish.guests??c.guests),guests:wish.guests??c.guests,checkIn:wish.checkIn??c.checkIn,checkOut:wish.checkOut??c.checkOut}
  if(!wish.checkOut&&next.checkIn&&(wish.nights||wish.checkIn&&c.checkIn&&c.checkOut))
    next.checkOut=new Date(Date.parse(next.checkIn)+(wish.nights?wish.nights*DAY:Date.parse(c.checkOut)-Date.parse(c.checkIn))).toISOString().slice(0,10)
  // Saves the change and lets the app send the same message again.
  const move=(criteria:typeof next,summary:string)=>{
    return publish(moveNeeds(out,t,criteria,summary))
  }
  const wrong=count===null?null:badCount(count,next.guests)
  if(wrong)return ask(wrong)
  // The city is clear even when the dates are not, so it moves first and the dates are asked for there.
  if(city&&city.id!==c.locationId&&(!next.checkIn||!next.checkOut||!next.guests))return move(inCity(c,city.id),'Mình chuyển sang tìm ở '+city.label+'.')
  if(!next.checkIn||!next.checkOut)return ask('Bạn chọn ngày nhận và trả phòng để mình tìm đúng giá và phòng trống nhé.',true)
  if(next.checkIn<today||next.checkIn>=next.checkOut)return ask('Bạn chọn lại ngày nhận và trả phòng nhé.',true)
  if(!next.guests)return ask('Bạn cho mình biết số khách nhé.',true)
  if((['locationId','guests','checkIn','checkOut','rooms'] as const).some(k=>next[k]!==c[k])){
    if(!matches(schemas.Criteria,next))return ask('Bạn kiểm tra lại ngày và số khách nhé.',true)
    return move(next,'Mình chuyển sang tìm ở '+(city?.label??place.label)+', '+short(next.checkIn)+'–'+short(next.checkOut)+' cho '+next.guests+' khách'+(next.rooms?', '+next.rooms+' phòng':'')+'.')
  }
  // Aliases are positions in this request, so a follow-up is matched again by id.
  const at=(list:{id:string}[],prefix:string,id:string|null)=>{const i=list.findIndex(x=>x.id===id);return i<0?null:prefix+(i+1)}
  if(previous)wish=mergeWish({...previous.wish,near:previous.nearId?at(sights,'p',previous.nearId):previous.wish.near===centre?centre:null,
    hotels:previous.hotelIds.flatMap(x=>at(hotels,'h',x)??[])},wish,gone)
  if(wish.band&&!wish.near)wish={...wish,near:centre}
  const sight=wish.near&&wish.near!==centre?sights[Number(wish.near.slice(1))-1]??null:null
  const near:Spot|null=wish.near===centre?{...center(place),name:'trung tâm '+place.label+(place.centerName?' ('+place.centerName+')':''),centre:true}:sight
  const only=wish.hotels.flatMap(a=>hotels[Number(a.slice(1))-1]?.id??[])

  // 2. The guest's profile and the hotels, then 3. search. The profile is read first so this search cannot shape it.
  const taste=await guestTaste(db,ownerId),found=await search(),spots=new Map(hotels.map(h=>[h.id,h]))
  const free=found.items.filter(x=>!only.length||only.includes(x.room.hotelId)),wanted=wish.facilities??[]
  // A hotel without the pool the guest asked for is no answer while another one has it.
  const rank=wish.stars,starred=(id:string)=>{const n=spots.get(id)?.stars??0;return !rank||(rank.exact?n===rank.min:n>=rank.min)}
  const within=(x:Card)=>{const spot=spots.get(x.room.hotelId),km=near&&spot?awayFrom(x,near,spot):null;return !wish.band||km!==null&&!outside(wish.band,km)}
  const priced=(x:Card)=>!wish.floorVnd||(wish.capPer==='NIGHT'?x.price.totalVnd/x.price.nights.length:x.price.totalVnd)>=wish.floorVnd
  const equipped=free.filter(x=>starred(x.room.hotelId)&&within(x)&&(!wish.sea||!!seaOf(x))&&priced(x)&&wanted.every(k=>listed(spots.get(x.room.hotelId)?.facilities??[],k))),narrowed=(wanted.length>0||!!rank||!!wish.band||!!wish.sea||!!wish.floorVnd)&&equipped.length>0
  // No room with a sea view: say so instead of offering rooms without one.
  const inland=!!wish.sea&&free.length>0&&!free.some(seaOf),pool=inland?[]:narrowed?equipped:free,rated=fitRooms(pool,wish,taste,spots,near,
    {nature:sights.filter(x=>x.tags.includes('NATURE')),centre:{...center(place),name:'trung tâm'}})
  // Another room of a hotel already shown is no new choice, unless the guest asked for that hotel.
  const skip=wish.another&&previous?new Set(previous.shown):new Set<string>()
  const passed=new Set(only.length?[]:found.items.filter(x=>skip.has(x.room.id)).map(x=>x.room.hotelId))
  const seen=new Set<string>(),ranked=rated.filter(x=>!skip.has(x.card.room.id)&&!passed.has(x.card.room.hotelId)&&(only.length>0||!seen.has(x.card.room.hotelId)&&!!seen.add(x.card.room.hotelId)))
  // A paid hotel must meet every wish in the message, just like the results. A guest who names a hotel sees only that one.
  const ads=only.length?[]:await sponsor(db,ranked.filter(x=>!x.misses.length).map(x=>x.card),card=>ranked.find(x=>x.card===card)!.reasons),paid=new Set(ads.map(a=>a.card.room.hotelId))
  const picks=ranked.filter(x=>!paid.has(x.card.room.hotelId)).slice(0,cards),offers=[...ads.map(a=>ranked.find(x=>x.card===a.card)!),...picks]
  if(!await phase('COMPOSING'))return
  const full=rated.filter(x=>!x.misses.length),asked=[near?wish.band?'cách '+near.name+' '+bandText(wish.band):'gần '+near.name:'',wish.area?.nature?'gần thiên nhiên':'',wish.area?.far?'xa trung tâm':'',rank?rank.min+' sao'+(rank.exact?'':' trở lên'):'',wish.sea?'tên phòng ghi hướng biển':'',...wanted.map(k=>(k==='beach'?'':'có ')+facilityLabel(k)),...wish.amenities.map(k=>'có '+labels[k]),wish.cancellable?'hủy được':'',
    wish.floorVnd?(wish.capVnd!==null?'từ ':'trên ')+vnd(wish.floorVnd)+(wish.capVnd!==null?'':wish.capPer==='NIGHT'?' mỗi đêm':' cả kỳ'):'',wish.best?'hạng sao cao trước':'',
    wish.capVnd!==null?'tối đa '+vnd(wish.capVnd)+(wish.capPer==='NIGHT'?' mỗi đêm':' cả kỳ'):'',wish.cheapest?'giá thấp nhất trước':''].filter(Boolean)
  const lines:string[]=[]
  if(wish.intent==='CANCEL_POLICY'){
    const free=pool.filter(x=>x.room.policy.cancelConfirmed).length
    lines.push(!pool.length?'':free===pool.length?'Tất cả '+free+' phòng phù hợp đều cho hủy trước ngày nhận phòng.':free?free+'/'+pool.length+' phòng phù hợp cho hủy trước ngày nhận phòng, kể cả khi đã xác nhận.':
      'Các phòng này chỉ hủy được khi đơn còn chờ xác nhận.','Danh mục chưa ghi phí hủy. Bạn xem lại điều kiện trong báo giá trước khi đặt.')
  }else if(asked.length)lines.push('Mình tìm theo: '+asked.join(', ')+'.')
  // How many hotels fit, and how many the guest has not seen yet.
  const fitting=new Set(full.map(x=>x.card.room.hotelId)),shownNow=new Set(offers.map(x=>x.card.room.hotelId))
  const left=[...fitting].filter(h=>!passed.has(h)&&!shownNow.has(h)).length
  const hint=left?'Còn '+left+' khách sạn chưa hiện, bạn nhắn "thêm" để xem tiếp.':''
  if(!only.length&&offers.length&&passed.size)lines.push('Đây là '+shownNow.size+' khách sạn tiếp theo.',hint||(offers.every(x=>!x.misses.length)?'Bạn đã xem hết khách sạn phù hợp.':'Các nơi đáp ứng đủ đã hiện hết, thẻ dưới đây ghi rõ còn thiếu gì.'))
  else if(!only.length&&fitting.size&&offers.length&&(narrowed||left))lines.push('Có '+fitting.size+' khách sạn đáp ứng và còn phòng.',hint)
  if(wish.missing.length)lines.push('TraVi chưa có dữ liệu về '+wish.missing.map(x=>x.replace(/^gần (?!biển)/i,'khoảng cách tới ')).join(', ')+' nên mình chưa lọc phần này.')
  if(inland)lines.push('Không có phòng nào còn trống '+(only.length?'ở khách sạn này':'ở '+place.label)+' trong kỳ này ghi hướng biển trong tên.')
  else if(!offers.length&&!skip.size&&!found.items.length&&c.rooms)lines.push(noRooms(c.rooms,c.guests))
  else if(!offers.length)lines.push(skip.size?'Bạn đã xem hết khách sạn hợp nhu cầu này. Bạn có thể đổi ngày, ngân sách hoặc bớt điều kiện để có thêm lựa chọn.':'Chưa có phòng trống hợp ngày, số khách và ngân sách hiện tại.')
  else if(asked.length&&!full.length)lines.push('Chưa có phòng đáp ứng đủ, đây là các phòng gần nhất với yêu cầu.')
  if(wish.cheapest&&!wish.another&&full.length&&previous?.shown.includes(full[0].card.room.id))lines.push(full[0].card.hotelName+' đã là giá thấp nhất với yêu cầu này.')
  if((near||wish.area)&&offers.length){
    const known=new Set(pool.map(x=>x.room.hotelId).filter(h=>spots.get(h)?.latitude!=null)).size,all=new Set(pool.map(x=>x.room.hotelId)).size
    if(known<all)lines.push('Mới đo được khoảng cách của '+known+'/'+all+' khách sạn.')
  }
  if(wish.capVnd!==null&&wish.capPer==='NIGHT'&&(read?read.price.per===null&&read.price.max_vnd!==null:!/dem\b/.test(canonical(text)))&&!previous?.wish.capVnd)lines.push('Nếu đó là ngân sách cả kỳ, bạn nhắn "toàn kỳ" nhé.')
  if(offers.length&&!asked.length&&!lines.length)lines.push(offers.some(x=>x.reasons.length)?'Mình chọn theo nhu cầu hiện tại và những gì bạn từng tìm, lưu hoặc đặt.':'Đây là các phòng hợp ngày và số khách của bạn.')
  if(offers.some(x=>x.card.combo))lines.push(c.rooms?'Mỗi lựa chọn là '+c.rooms+' phòng trong cùng một khách sạn, đặt trọn trong một đơn.':'Không có phòng đơn lẻ nào đủ chỗ nên mình ghép nhiều phòng trong cùng một khách sạn.')
  if(offers.length)lines.push('Giá toàn kỳ đã gồm thuế, phí. Phòng chưa được giữ.')
  out.summary=lines.filter(Boolean).join(' ')
  if(!offers.length)out.status='NEEDS_INPUT'
  out.resultSetId=found.resultSetId
  out.roomCards=picks.map(x=>x.card)
  const about=await aboutHotels(db,picks.map(x=>x.card.room.hotelId))
  out.fit=picks.map(x=>cardFit(x.card.room.id,about.get(x.card.room.hotelId),x.reasons,x.misses))
  out.finder={wish,nearId:sight?.id??null,hotelIds:only,shown:[...skip,...offers.map(x=>x.card.room.id)]} satisfies Finder
  offerCards(out,picks.map(x=>x.card))
  if(!await phase('VALIDATING'))return
  await publish(async tx=>{
    await keepCards(tx,t,out)
    if(ads.length)out.sponsored=await publishAds(tx,ads)
  })
}
