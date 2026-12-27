import {aboutHotels,cardFit} from './highlights.js'
import type {Prisma,PrismaClient} from '@prisma/client'
import {noHotelsAt,unlistedPlace} from './elsewhere.js'
import {earlier,meant} from './history.js'
import {facilitiesOf,facilityLabel,listed} from './facilities.js'
import {randomUUID} from 'node:crypto'
import {matches,schemas} from '../../../core/contract.js'
import {inCity} from '../../catalog/criteria.js'
import {publishAds,sponsor} from '../../ads/ads.service.js'
import type {ComboCard} from '../../catalog/combos.js'
import {type Alternative,similarHotels} from '../../trips/similar-hotels.js'
import {type Plan,planTrip} from '../../trips/trip-planner.js'
import type {WeatherService} from '../../weather/weather.service.js'
import {privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import {valid} from '../model/json-schema.js'
import {FixtureModel} from '../model/model-gateway.js'
import type {Lists,Understood,themeKeys} from './reading.js'
import {alreadyApplied} from './applied.js'
import {badCount,noRooms,roomCount,roomsFor} from './room-count.js'
import {noteSchema,readTrip,safeNote,says,spoken,type TripAsk,type TripWish,wantedText,wishSchema} from './trip-reader.js'

type Tx=Prisma.TransactionClient
type Cards=ComboCard[]
/** Saved with the answer so a later message can change this trip instead of starting over. */
export type ChatTrip={plan:Plan,note:string|null,preferIds:string[],excludeIds:string[],alternatives?:Alternative[],choosing?:boolean}
type Turn={id:string,ownerId:string,contextId:string,revision:number,text:string,criteria:any,independent:boolean,previous:ChatTrip|null,/** What the model understood, with the lists it saw. Without it the words are read here. */read?:Understood,lists?:Lists}
type Deps={db:PrismaClient,model:FixtureModel,weather:WeatherService,search:()=>Promise<{items:Cards,resultSetId:string}>,
  phase:(stage:string,publish?:(tx:Tx)=>Promise<void>)=>Promise<unknown>}
const DAY=86400000,maxText=500,maxNights=7
const add=(date:string,days:number)=>new Date(Date.parse(date)+days*DAY).toISOString().slice(0,10)
const vnd=(n:number)=>n.toLocaleString('vi-VN')+' ₫',short=(d:string)=>d.slice(8)+'/'+d.slice(5,7)

// Names people use besides the label.
const nicknames:Record<string,string[]>={'TP. Hồ Chí Minh':['sài gòn','hồ chí minh','tphcm','tp hcm'],'Sa Pa':['sapa']}
const cityNames=(label:string)=>[...label.normalize('NFC').toLowerCase().split(' - '),...nicknames[label]??[]]
/** The newest trip in this conversation. Reading it needs no lease because it is only the owner's own answer. */
export async function lastTrip(db:PrismaClient,ownerId:string,contextId:string){
  const rows=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:8,select:{validatedResponse:true}})
  return rows.map(r=>(r.validatedResponse as {trip?:ChatTrip}|null)?.trip).find(Boolean)??null
}
// Wishes that name a kind of food or place instead of one place. A place answers a wish only through its tags; a wish
// no place is tagged with is reported as missing. The words are read only when there is no model.
const themes:Record<typeof themeKeys[number],{label:string,words:string}>={HOTPOT:{label:'lẩu',words:'lẩu'},COFFEE:{label:'cà phê',words:'cà phê|cafe|coffee'},
  GRILL:{label:'đồ nướng',words:'nướng|bbq'},BROKEN_RICE:{label:'cơm tấm',words:'cơm tấm'},NOODLES:{label:'bún, phở',words:'bún|phở'},VEGETARIAN:{label:'món chay',words:'món chay|ăn chay|quán chay'},
  SEAFOOD:{label:'hải sản',words:'hải sản'},EUROPEAN:{label:'món Âu',words:'món âu|đồ âu'},FLOWERS:{label:'hoa',words:'hoa|ngắm hoa'}}
/** One message to one itinerary. The model reads wishes and writes a short note. Places, hours, money and rooms
 * come from the database. A city, dates or guests in the message update the search first. Nothing is booked here. */
export async function answerTrip(t:Turn,{db,model,weather,search,phase}:Deps){
  const {id,ownerId,contextId,revision,text,criteria:c,read}=t
  const out:any={turnId:id,contextRevision:revision,status:'ANSWER',summary:'',evidenceRefs:[],roomCards:[],resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]}
  const publish=(work?:(tx:Tx)=>Promise<void>)=>phase('DONE',async tx=>{
    await work?.(tx)
    const {count}=await tx.conversationTurn.updateMany({where:{id,state:'PROCESSING',leaseUntil:{gt:new Date()}},data:{validatedResponse:JSON.parse(JSON.stringify(out)),promptVersion:'trip-v1',state:'COMPLETED',stage:'DONE'}})
    if(!count)throw Error('expired')
  })
  const ask=(summary:string,again=false)=>{
    out.status='NEEDS_INPUT';out.summary=summary
    // Lets the app send the same message again once the missing criteria are confirmed.
    if(again)out.actions.push({type:'ASK_ASSISTANT',resourceId:id,label:'Tạo lịch trình'})
    return publish()
  }
  if(!t.independent)return ask('Bạn đổi sang nhu cầu đang tìm để tạo lịch trình.')
  if(text.length>maxText)return ask('Bạn viết ngắn gọn hơn để mình lên lịch trình nhé.')
  const cities=await db.location.findMany({orderBy:{id:'asc'}}),current=cities.find(l=>l.id===c.locationId)
  // "Bảo tàng Hồ Chí Minh" in Phan Thiết is a place to visit, not a wish to change city.
  const here={where:{locationId:current?.id,active:true},select:{name:true}} as const
  const local=current?[...await db.attraction.findMany(here),...await db.restaurant.findMany(here)].map(p=>p.name.normalize('NFC').toLowerCase()):[]
  const words=local.reduce((rest,name)=>rest.replaceAll(name,' '),text.normalize('NFC').toLowerCase()).replace(/(?:chủ tịch|bảo tàng|lăng|bác) hồ chí minh/g,' ')
  const named=read?cities.filter(l=>read.cityIds.includes(l.id)):cities.filter(l=>{
    // "hai phòng" and "Hải Phòng" are the same without tones, so this name needs them.
    return cityNames(l.label).some(name=>words.includes(name)||normalize(name)!=='hai phong'&&new RegExp('\\b'+normalize(name)+'\\b').test(normalize(words)))
  })
  const others=named.filter(l=>l.id!==current?.id),lost=named.length?undefined:read?read.destination.unlisted:unlistedPlace(words,cities.map(l=>l.label))
  if(lost)return ask(noHotelsAt(lost))
  // "Từ Đà Nẵng đi Hội An" keeps the current city. Two new ones need a choice.
  const stays=named.length>others.length
  if(!stays&&others.length>1)return ask('Mỗi lịch trình ở một thành phố. Bạn muốn đi '+others.map(l=>l.label).join(' hay ')+'?')
  const place=stays?current:others[0]??current
  if(!place)return ask('Bạn chọn điểm đến để mình lên lịch trình nhé.')
  if(!await db.attraction.count({where:{locationId:place.id,active:true}}))return ask('TraVi chưa có điểm tham quan ở '+place.label+' nên chưa lên lịch trình được. Bạn vẫn có thể tìm phòng ở đây.')
  // A trip made for another city is not edited here.
  const previous=t.previous?.plan.locationId===place.id?t.previous:null

  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:place.timezone}).format(Date.now()),where={locationId:place.id,active:true}
  const sights=await db.attraction.findMany({where,select:{id:true,name:true,tags:true,outdoor:true},orderBy:[{priority:'desc'},{id:'asc'}],take:40})
  const food=await db.restaurant.findMany({where,select:{id:true,name:true,tags:true,drink:true,priceMinVnd:true},orderBy:{id:'asc'},take:40})
  const known=[...sights.map(x=>({...x,priceMin:0,drink:false})),...food.map(({priceMinVnd,...f})=>({...f,priceMin:priceMinVnd===null?Number.MAX_SAFE_INTEGER:Number(priceMinVnd),outdoor:false}))].filter(p=>!privateText(p.name))
  const request:TripAsk={version:'trip-v1',today,text,current:{checkIn:c.checkIn,checkOut:c.checkOut,guests:c.guests},hasPlan:!!previous,
    places:known.map(({name,tags,outdoor},i)=>({alias:'p'+(i+1),name,tags,outdoor}))}
  const history=await earlier(db,t,request)
  if(history.length)request.history=history
  // A hotel named after "chọn" or "đổi sang" replaces the current one. The button sends exactly this wording.
  const spots=await db.hotel.findMany({where:{locationId:place.id},select:{id:true,name:true,latitude:true,longitude:true,facilities:true},orderBy:{id:'asc'}}),said0=normalize(text)
  const picked=read?previous&&read.trip.change_hotel?spots.find(h=>h.id===read.hotelIds[0])??null:null:previous&&/\b(?:chon|doi sang|doi qua|chuyen sang|lay)\b/.test(said0)?
    spots.filter(h=>said0.includes(normalize(h.name))).sort((a,b)=>b.name.length-a.name.length)[0]??null:null
  const button=!!picked&&said0==='chon '+normalize(picked.name)+' cho lich trinh'
  let wish:TripWish
  if(button)wish={version:'trip-v1',intent:'EDIT',interests:[],pace:null,checkIn:null,checkOut:null,nights:null,guests:null,budgetVnd:null,budgetPer:'TRIP',prefer:[],avoid:[],changeHotel:true}
  else if(read){
    const {trip:w,stay,guests:g}=read,alias=(ids:string[])=>ids.flatMap(id=>{const i=known.findIndex(p=>p.id===id);return i<0?[]:['p'+(i+1)]}),people=g.total??(g.change!==null&&c.guests?c.guests+g.change:null)
    if(people!==null&&(people<1||people>20))return ask('Mỗi chuyến từ 1 đến 20 khách. Bạn nhắn lại số người nhé.')
    wish={version:'trip-v1',intent:previous&&read.intent==='TRIP_EDIT'?'EDIT':'PLAN',interests:w.interests,pace:w.pace,checkIn:stay.check_in,checkOut:stay.check_out,nights:stay.check_out?null:stay.nights,guests:people,
      budgetVnd:w.budget_vnd??read.price.max_vnd,budgetPer:w.budget_per,prefer:alias(read.preferIds),avoid:alias(read.avoidIds),changeHotel:w.change_hotel}
  }
  else try{
    const answer:any=await model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'))
    for(const key of ['prefer','avoid'])if(Array.isArray(answer?.[key]))answer[key]=answer[key].map((x:unknown)=>request.places.find(p=>p.name===x)?.alias??x)
    if(!valid(wishSchema,answer))throw Error('INVALID_TRIP')
    const named=(alias:string)=>{const name=known[Number(alias.slice(1))-1]?.name;return !previous&&!!name&&history.some(h=>h.guest.includes(name))||meant(text,history,name)}
    wish={...answer as TripWish,prefer:answer.prefer.filter(named),avoid:answer.avoid.filter(named)}
  }catch{
    // The model is optional. A cancelled or expired turn still stops at the next phase.
    wish=readTrip(request)
    out.warnings.push('Đang dùng bộ xếp lịch cơ bản.')
  }
  if(!read&&previous&&!wish.pace&&/\b(?:bot|giam|it) (?:\S+ )?(?:diem|noi|cho)\b|\b(?:nhe nhang|thong tha|cham) hon\b/.test(said0)&&!wish.avoid.length)wish={...wish,intent:'EDIT',pace:'RELAXED'}
  if(picked)wish={...wish,intent:'EDIT',changeHotel:true}
  if(!await phase('RETRIEVING'))return
  if(wish.intent==='OTHER')return ask('Bạn muốn mình lên lịch trình cho chuyến đi này không? Hãy cho mình biết sở thích của bạn.')
  // Numbers count only when the message has some, so a model cannot invent them.
  const said=spoken(text)
  if(!read)wish={...wish,...(said.date?{}:{checkIn:null,checkOut:null,nights:null}),...(said.people?{}:{guests:null}),...(said.number?{}:{budgetVnd:null})}
  // Rooms count from what the guest sees: their own number, or the combo in the current plan.
  const applied=await alreadyApplied(db,t),now=c.rooms??(previous?.plan.lodging as ComboCard|null|undefined)?.combo?.roomCount??1
  const spokenRooms=read?read.rooms.total??(read.rooms.change!==null?Math.max(1,now+read.rooms.change):null):roomCount(text,now),count=applied?null:spokenRooms,aboutRooms=spokenRooms!==null
  if(applied)wish={...wish,checkIn:null,checkOut:null,nights:null,guests:null}
  // A new number of rooms changes this trip and is not a wish for another hotel.
  if(!read&&aboutRooms&&previous&&!/\blich trinh moi\b|\blen lich\b/.test(said0))wish={...wish,intent:'EDIT',changeHotel:wish.changeHotel&&said0.includes('khach san')}
  const next={...inCity(c,place.id),...roomsFor(count,c.rooms,wish.guests??c.guests),guests:wish.guests??c.guests,checkIn:wish.checkIn??c.checkIn,checkOut:wish.checkOut??c.checkOut}
  if(!wish.checkOut&&next.checkIn){
    if(wish.nights!==null)next.checkOut=add(next.checkIn,wish.nights)
    // A new arrival keeps the length of the stay.
    else if(wish.checkIn&&c.checkIn&&c.checkOut)next.checkOut=add(next.checkIn,(Date.parse(c.checkOut)-Date.parse(c.checkIn))/DAY)
  }
  // Saves the change and lets the app send the same message again.
  const move=(criteria:typeof next,summary:string)=>{
    out.summary=summary
    out.proposedPatch={proposalId:randomUUID(),baseRevision:revision,criteria,source:'CHAT',requiresConfirmation:false}
    out.actions.push({type:'ASK_ASSISTANT',resourceId:id,label:'Tạo lịch trình'})
    return publish(async tx=>{await tx.contextProposal.create({data:{id:out.proposedPatch.proposalId,contextId,ownerId,baseRevision:revision,criteria,source:'CHAT',expiresAt:new Date(Date.now()+300000)}})})
  }
  const wrong=count===null?null:badCount(count,next.guests)
  if(wrong)return ask(wrong)
  // The city is clear even when the dates are not, so it moves first and the dates are asked for there.
  if(next.locationId!==c.locationId&&(!next.checkIn||!next.checkOut||!next.guests))return move(inCity(c,place.id),'Mình chuyển sang chuyến đi '+place.label+'.')
  if(!next.checkIn||!next.checkOut)return ask('Bạn chọn ngày nhận và trả phòng để mình lên lịch trình nhé.',true)
  const nights=(Date.parse(next.checkOut)-Date.parse(next.checkIn))/DAY
  if(next.checkIn<today||nights<1||nights>maxNights)return ask('Lịch trình cần từ 1 đến '+maxNights+' đêm. Bạn chọn lại ngày nhé.',true)
  if(!next.guests)return ask('Bạn cho mình biết số khách nhé.',true)
  if(next.locationId!==c.locationId||next.guests!==c.guests||next.checkIn!==c.checkIn||next.checkOut!==c.checkOut||next.rooms!==c.rooms){
    if(!matches(schemas.Criteria,next))return ask('Bạn kiểm tra lại ngày và số khách nhé.',true)
    return move(next,'Mình chuyển sang chuyến đi '+place.label+', '+short(next.checkIn)+'–'+short(next.checkOut)+' cho '+next.guests+' khách'+(next.rooms?', '+next.rooms+' phòng':'')+' rồi lên lịch ngay.')
  }

  const base=wish.intent==='EDIT'?previous:null
  const real=(aliases:string[])=>aliases.flatMap(a=>known[Number(a.slice(1))-1]?.id??[]),avoid=real(wish.avoid),prefer=real(wish.prefer),missing:string[]=[]
  // A first plan counts what the guest said they like earlier. A later message only changes the plan it already shaped.
  const liked=[...(previous?[]:history.map(h=>h.guest)),text].map(wantedText).join('. ')
  for(const [key,{label,words}] of Object.entries(themes) as [typeof themeKeys[number],{label:string,words:string}][])if(read?read.trip.themes.includes(key):says(liked,words)){
    const match=known.filter(p=>p.tags.includes(key)&&!avoid.includes(p.id))
    // A place already asked for wins. Then one where this is the main thing, then the cheaper one.
    if(!match.length)missing.push(label)
    else if(!match.some(p=>prefer.includes(p.id)))prefer.push(match.sort((a,b)=>a.tags.indexOf(key)-b.tags.indexOf(key)||Number(b.drink)-Number(a.drink)||a.priceMin-b.priceMin)[0].id)
  }
  // "Khách sạn có bể bơi" is about the hotel of the trip. Without a word for the hotel it may be about a place to visit.
  const wanted=read?read.wants.facilities:/\b(?:khach san|cho o|cho nghi|resort|homestay)\b/.test(said0)?facilitiesOf(text):[]
  const unread=!applied&&!wanted.length&&!!previous&&!aboutRooms&&!picked&&wish.intent==='EDIT'&&!prefer.length&&!avoid.length&&!wish.changeHotel&&!wish.interests.length&&!wish.pace&&wish.budgetVnd===null
  const preferIds=[...new Set([...(base?.preferIds??[]).filter(x=>!avoid.includes(x)),...prefer])]
  // "Cheaper" is checked against real prices here. A model only says that the guest wants another hotel.
  const old=base?.plan.lodging,wantsLess=!!old&&(read?read.sort==='CHEAPEST':/\bre hon\b|\btiet kiem hon\b|\bbot mac\b/.test(normalize(text)))
  const found=await search(),cheaper=wantsLess?found.items.filter(x=>x.price.totalVnd<old.price.totalVnd&&x.room.hotelId!==old.room.hotelId):[]
  const taken=picked?found.items.filter(x=>x.room.hotelId===picked.id):[],same=found.items.filter(x=>x.room.hotelId===old?.room.hotelId)
  // Keep the room as well as the hotel, unless it is gone. A picked hotel keeps the room that was offered.
  const offered=taken.length?previous?.alternatives?.find(a=>a.card.room.hotelId===picked!.id)?.card.room.id:old?.room.id
  // Asking for another hotel shows a choice and changes nothing yet. The hotel moves when the guest picks one,
  // when a new budget is given, or when it is full.
  const equipped=wanted.length?found.items.filter(x=>wanted.every(k=>listed(spots.find(h=>h.id===x.room.hotelId)?.facilities??[],k))):[],already=equipped.filter(x=>x.room.hotelId===old?.room.hotelId)
  const keep=taken.length?taken:equipped.length?already.length?already:equipped:wish.budgetVnd===null&&same.length?same:found.items,rooms=keep.some(x=>x.room.id===offered)?keep.filter(x=>x.room.id===offered):keep
  const excludeIds=[...new Set([...(base?.excludeIds??[]).filter(x=>!prefer.includes(x)),...avoid.filter(x=>!prefer.includes(x))])].filter(x=>!spots.some(h=>h.id===x))
  const total=wish.budgetVnd===null?null:wish.budgetVnd*(wish.budgetPer==='PERSON'?next.guests:1)
  // Rooms keep every filter of the current search, so the suggested room is one the guest can really book.
  const forecast=await weather.get({locationId:place.id,checkIn:next.checkIn,checkOut:next.checkOut})
  const q={locationId:place.id,checkIn:next.checkIn,checkOut:next.checkOut,guests:next.guests,budgetTotalVnd:total??base?.plan.costs.budgetTotalVnd??null,
    interests:wish.interests.length?[...new Set(wish.interests)]:base?.plan.interests??[],pace:wish.pace??base?.plan.pace??'NORMAL',roomId:null,excludeIds}
  const {plan,ads}=await db.$transaction(async tx=>{
    const plan=await planTrip(tx,q,place.label,forecast,rooms,new Set(preferIds))
    // The hotel of the plan goes first with its own room: when it pays, its card carries the label too.
    const fits=wanted.length?equipped:found.items,own=plan.lodging&&fits.some(x=>x.room.hotelId===plan.lodging!.room.hotelId)?[plan.lodging as (typeof fits)[number]]:[]
    return {plan,ads:await sponsor(tx,[...own,...fits],()=>wanted.map(k=>k==='beach'?'Gần biển':'Có '+facilityLabel(k)))}
  },{isolationLevel:'RepeatableRead'})
  if(!await phase('COMPOSING'))return
  let note:string|null=null
  try{
    const answer=await model.call('final',id,ownerId,revision,{version:'trip-final-v1',...(history.length?{history}:{}),text,pace:plan.pace,interests:plan.interests,days:plan.days.map(d=>d.items.flatMap(i=>i.place?.name??[]))},()=>phase('VALIDATING'))
    if(valid(noteSchema,answer)&&safeNote(answer.note)&&!privateText(answer.note))note=answer.note.trim()
  }catch{/* The plan is complete without a note. */}
  if(!await phase('VALIDATING'))return
  const placed=new Set(plan.days.flatMap(d=>d.items).flatMap(i=>i.place?.id??[])),left=known.filter(p=>prefer.includes(p.id)&&!placed.has(p.id)).map(p=>p.name)
  const {lodging}=plan,{budgetTotalVnd:budget,extraMaxVnd}=plan.costs,high=(lodging?.price.totalVnd??0)+extraMaxVnd
  // Shown behind "Đổi khách sạn", so the guest sees them at once. Prices are from the same search as the plan.
  const alternatives=lodging?similarHotels(cheaper.length?cheaper:found.items,lodging,new Map(spots.map(h=>[h.id,h]))):[]
  // Said only for places that were in the plan before and are not any more.
  const was=new Set(base?.plan.days.flatMap(d=>d.items).flatMap(i=>i.place?.id??[])??[]),gone=known.filter(p=>avoid.includes(p.id)&&was.has(p.id)&&!placed.has(p.id)).map(p=>p.name)
  const choosing=wish.changeHotel&&!picked&&!!old&&lodging?.room.hotelId===old.room.hotelId
  out.summary=['Lịch trình '+(nights+1)+' ngày '+nights+' đêm ở '+plan.label+' cho '+plan.guests+' khách'+((lodging as ComboCard|null)?.combo?', '+(lodging as ComboCard).combo!.roomCount+' phòng cùng khách sạn':'')+(plan.costs.budgetTotalVnd?', ngân sách '+vnd(plan.costs.budgetTotalVnd)+' cho cả chuyến':'')+'.',
    budget&&lodging?high<=budget?'Tính ở mức chi cao nhất hết '+vnd(high)+', còn dư '+vnd(budget-high)+'.':'Ở mức chi cao nhất hết '+vnd(high)+', vượt '+vnd(high-budget)+'.':'',
    wanted.length&&!taken.length&&found.items.length?equipped.length?'Khách sạn '+wanted.map(k=>(k==='beach'?'':'có ')+facilityLabel(k)).join(', ')+'.':'Chưa có khách sạn trống nào được xác nhận '+wanted.map(k=>(k==='beach'?'':'có ')+facilityLabel(k)).join(', ')+'.':'',
    gone.length?'Đã bỏ '+gone.join(', ')+' khỏi lịch.':'',
    missing.length?'TraVi chưa có nơi nào về '+missing.join(', ')+'.':'',
    unread&&!missing.length?'Mình chưa nhận ra thay đổi cụ thể nên giữ nguyên lịch. Bạn nhắn tên nơi muốn thêm hoặc bỏ nhé.':'',
    left.length?'Chưa xếp được '+left.join(', ')+' vì không khớp giờ hoặc quá xa.':'',
    picked?taken.length?'Đã đổi sang '+picked.name+'.':picked.name+' đã hết phòng hoặc không hợp nhu cầu này nên mình giữ khách sạn cũ.':'',
    wantsLess&&!cheaper.length?'Chưa có khách sạn nào khác rẻ hơn '+old.hotelName+' cho kỳ này.':'',
    choosing&&!(wantsLess&&!cheaper.length)?alternatives.length?'Bạn chọn một trong '+alternatives.length+' khách sạn '+(cheaper.length?'rẻ hơn':'tương tự')+' bên dưới để thay '+old!.hotelName+'.':'Không còn khách sạn nào khác hợp nhu cầu này.':'',
    lodging?'Bạn có thể đặt phòng ngay bên dưới. Các điểm còn lại là gợi ý, bạn tự đến.':(c.rooms&&!found.items.length?noRooms(c.rooms,plan.guests):'Chưa có phòng hợp nhu cầu hiện tại.')+' Các điểm trong lịch là gợi ý, bạn tự đến.'].filter(Boolean).join(' ')
  out.trip={plan,note,preferIds,excludeIds,alternatives,choosing} satisfies ChatTrip
  out.resultSetId=found.resultSetId
  if(lodging){
    out.roomCards=[lodging]
    const fit=cardFit(lodging.room.id,(await aboutHotels(db,[lodging.room.hotelId])).get(lodging.room.hotelId),[])
    if(fit.highlights.length)out.fit=[fit]
    const key=randomUUID()
    out.evidenceRefs.push(key)
    out.evidence.push({id:key,kind:'CATALOG',resourceId:lodging.room.id,version:lodging.room.version,excerpt:lodging.price.totalVnd+' ₫ · Toàn kỳ',observedAt:new Date().toISOString()})
    out.actions.push({type:'OPEN_ROOM',resourceId:lodging.room.id,label:'Chi tiết'},{type:'REVIEW_QUOTE',resourceId:lodging.room.id,label:'Đặt phòng · '+vnd(lodging.price.totalVnd)})
  }
  await publish(async tx=>{
    const set=await tx.resultSet.findFirst({where:{id:out.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
    if(!set||lodging&&!(set.roomIds as string[]).includes(lodging.room.id))throw Error('RESULT_SET_EXPIRED')
    for(const {version,...e} of out.evidence){
      if(!await tx.roomType.count({where:{id:e.resourceId,active:true,version}}))throw Error('STALE_ROOM')
      await tx.evidence.create({data:{...e,turnId:id,resourceVersion:version}})
    }
    if(ads.length)out.sponsored=await publishAds(tx,ads)
  })
}
