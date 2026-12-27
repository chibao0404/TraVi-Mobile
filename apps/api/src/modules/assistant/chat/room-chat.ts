import type {Prisma,PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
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
import {keepCards,offerCards} from './card-answer.js'
import {aboutHotels,cardFit} from './highlights.js'
import {type Card,fitRooms,labels,type Spot} from './room-fit.js'
import {badCount,noRooms,roomCount,roomsFor} from './room-count.js'
import {centre,freeText,mergeWish,readRoom,type RoomAsk,roomSchema,roomText,type RoomWish,withWords} from './room-reader.js'
import {spoken} from './trip-reader.js'

type Tx=Prisma.TransactionClient
/** Kept with the answer for follow-ups. Removed before the answer reaches the app. */
type Finder={wish:RoomWish,shown:string[],nearId:string|null,hotelIds:string[]}
type Turn={id:string,ownerId:string,contextId:string,revision:number,text:string,criteria:any}
type Deps={db:PrismaClient,model:FixtureModel,search:()=>Promise<{items:Card[],resultSetId:string}>,
  phase:(stage:string,publish?:(tx:Tx)=>Promise<void>)=>Promise<unknown>}
const DAY=86400000,cards=3
const vnd=(n:number)=>n.toLocaleString('vi-VN')+' ₫',short=(d:string)=>d.slice(8)+'/'+d.slice(5,7)

/** Reads the message against the catalog's own names. Returns null when another path should answer. */
export async function openRooms(db:PrismaClient,{ownerId,contextId,text,criteria:c}:Turn,open=false){
  const place=c.locationId?await db.location.findUnique({where:{id:c.locationId}}):null
  if(!place)return null
  const where={locationId:place.id},spot={id:true,name:true,latitude:true,longitude:true} as const
  const sights=(await db.attraction.findMany({where:{...where,active:true},select:{...spot,tags:true},orderBy:[{priority:'desc'},{id:'asc'}],take:30})).filter(x=>!privateText(x.name))
  const hotels=(await db.hotel.findMany({where:{...where,roomType:{some:{active:true}}},select:{...spot,facilities:true,stars:true},orderBy:{id:'asc'},take:60})).filter(x=>!privateText(x.name))
  const cities=await db.location.findMany({select:{id:true,label:true},orderBy:{id:'asc'},take:100})
  const names=await db.roomType.findMany({where:{active:true,hotel:where},select:{name:true},take:100})
  const last=await db.conversationTurn.findFirst({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],select:{validatedResponse:true}})
  const previous=(last?.validatedResponse as {finder?:Finder}|null)?.finder??null
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:place.timezone}).format(Date.now())
  const tag=(prefix:string,list:string[])=>list.map((name,i)=>({alias:prefix+(i+1),name}))
  const request:RoomAsk={version:'room-v1',today,text,current:{city:place.label,checkIn:c.checkIn,checkOut:c.checkOut,guests:c.guests},hasResults:!!previous,
    places:tag('p',sights.map(x=>x.name)),hotels:tag('h',hotels.map(x=>x.name)),cities:tag('t',cities.map(x=>x.label))}
  // open: a real model reads free wording that the keyword rules would turn away.
  const rooms=names.map(x=>x.name),counted=roomCount(text,c.rooms??1)!==null&&!/\b(?:dat|giu|chot|huy) (?:phong|don)\b|\bso sanh\b/.test(normalize(text))
  return counted||open&&freeText(request,rooms)||roomText(request,readRoom(request),rooms)?{request,place,sights,hotels,cities,previous,today}:null
}
/** Understand the message, add what the guest already told TraVi, then search and explain each suggestion. */
export async function answerRooms(t:Turn,open:NonNullable<Awaited<ReturnType<typeof openRooms>>>,{db,model,search,phase}:Deps){
  const {id,ownerId,contextId,revision,text,criteria:c}=t,{request,place,sights,hotels,cities,previous,today}=open
  const out:any={turnId:id,contextRevision:revision,status:'ANSWER',summary:'',evidenceRefs:[],roomCards:[],resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]}
  const publish=(work?:(tx:Tx)=>Promise<void>)=>phase('DONE',async tx=>{
    await work?.(tx)
    const {count}=await tx.conversationTurn.updateMany({where:{id,state:'PROCESSING',leaseUntil:{gt:new Date()}},data:{validatedResponse:JSON.parse(JSON.stringify(out)),promptVersion:'room-v1',state:'COMPLETED',stage:'DONE'}})
    if(!count)throw Error('expired')
  })
  const again=()=>out.actions.push({type:'ASK_ASSISTANT',resourceId:id,label:'Tìm phòng'})
  const ask=(summary:string,retry=false)=>{out.status='NEEDS_INPUT';out.summary=summary;if(retry)again();return publish()}

  // 1. The message.
  let wish:RoomWish
  try{
    const answer=await model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'))
    if(!valid(roomSchema,answer))throw Error('INVALID_ROOM_WISH')
    wish=answer
  }catch{
    wish=readRoom(request)
    out.warnings.push('Đang dùng bộ đọc yêu cầu cơ bản.')
  }
  wish=withWords(wish,request)
  if(!await phase('RETRIEVING'))return
  // Numbers count only when the message has some, so a model cannot invent them.
  const said=spoken(text)
  wish={...wish,...(said.date?{}:{checkIn:null,checkOut:null,nights:null}),...(said.people?{}:{guests:null}),...(said.number?{}:{capVnd:null})}
  if(wish.intent==='CANCEL_POLICY')wish.cancellable=true
  // Words the server did not find in the message are not repeated back to the guest.
  wish.missing=wish.missing.filter(x=>normalize(text).includes(normalize(x))||x==='vị trí hiện tại của bạn')
  const applied=await alreadyApplied(db,t),count=applied?null:roomCount(text,c.rooms??1)
  if(wish.intent==='UNKNOWN'&&(count!==null||applied&&roomCount(text,1)!==null))wish.intent='FIND'
  if(wish.intent==='UNKNOWN')return ask('Mình chưa có thông tin để trả lời câu này. Bạn có thể hỏi về giá, vị trí, tiện nghi hoặc chính sách hủy của phòng.')
  if(applied)wish={...wish,city:null,checkIn:null,checkOut:null,nights:null,guests:null}
  const city=cities[Number(wish.city?.slice(1))-1]
  const next={...inCity(c,city?.id??c.locationId),...roomsFor(count,c.rooms,wish.guests??c.guests),guests:wish.guests??c.guests,checkIn:wish.checkIn??c.checkIn,checkOut:wish.checkOut??c.checkOut}
  if(!wish.checkOut&&next.checkIn&&(wish.nights||wish.checkIn&&c.checkIn&&c.checkOut))
    next.checkOut=new Date(Date.parse(next.checkIn)+(wish.nights?wish.nights*DAY:Date.parse(c.checkOut)-Date.parse(c.checkIn))).toISOString().slice(0,10)
  // Saves the change and lets the app send the same message again.
  const move=(criteria:typeof next,summary:string)=>{
    out.summary=summary
    out.proposedPatch={proposalId:randomUUID(),baseRevision:revision,criteria,source:'CHAT',requiresConfirmation:false}
    again()
    return publish(async tx=>{await tx.contextProposal.create({data:{id:out.proposedPatch.proposalId,contextId,ownerId,baseRevision:revision,criteria,source:'CHAT',expiresAt:new Date(Date.now()+300000)}})})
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
    hotels:previous.hotelIds.flatMap(x=>at(hotels,'h',x)??[])},wish,text)
  const sight=wish.near&&wish.near!==centre?sights[Number(wish.near.slice(1))-1]??null:null
  const near:Spot|null=wish.near===centre?{...center(place),name:'trung tâm '+place.label+(place.centerName?' ('+place.centerName+')':'')}:sight
  const only=wish.hotels.flatMap(a=>hotels[Number(a.slice(1))-1]?.id??[])

  // 2. The guest's profile and the hotels, then 3. search. The profile is read first so this search cannot shape it.
  const taste=await guestTaste(db,ownerId),found=await search(),spots=new Map(hotels.map(h=>[h.id,h]))
  const free=found.items.filter(x=>!only.length||only.includes(x.room.hotelId)),wanted=wish.facilities??[]
  // A hotel without the pool the guest asked for is no answer while another one has it.
  const equipped=wanted.length?free.filter(x=>wanted.every(k=>listed(spots.get(x.room.hotelId)?.facilities??[],k))):free,narrowed=wanted.length>0&&equipped.length>0
  const pool=narrowed?equipped:free,rated=fitRooms(pool,wish,taste,spots,near,
    {nature:sights.filter(x=>x.tags.includes('NATURE')),centre:{...center(place),name:'trung tâm'}})
  const skip=wish.another&&previous?new Set(previous.shown):new Set<string>()
  const seen=new Set<string>(),ranked=rated.filter(x=>!skip.has(x.card.room.id)&&(only.length>0||!seen.has(x.card.room.hotelId)&&!!seen.add(x.card.room.hotelId)))
  // A paid hotel must meet every wish in the message, just like the results. A guest who names a hotel sees only that one.
  const ads=only.length?[]:await sponsor(db,ranked.filter(x=>!x.misses.length).map(x=>x.card),card=>ranked.find(x=>x.card===card)!.reasons),paid=new Set(ads.map(a=>a.card.room.hotelId))
  const picks=ranked.filter(x=>!paid.has(x.card.room.hotelId)).slice(0,cards),offers=[...ads.map(a=>ranked.find(x=>x.card===a.card)!),...picks]
  if(!await phase('COMPOSING'))return
  const full=rated.filter(x=>!x.misses.length),asked=[near?'gần '+near.name:'',wish.area?.nature?'gần thiên nhiên':'',wish.area?.far?'xa trung tâm':'',...wanted.map(k=>(k==='beach'?'':'có ')+facilityLabel(k)),...wish.amenities.map(k=>'có '+labels[k]),wish.cancellable?'hủy được':'',
    wish.capVnd!==null?'tối đa '+vnd(wish.capVnd)+(wish.capPer==='NIGHT'?' mỗi đêm':' cả kỳ'):'',wish.cheapest?'giá thấp nhất trước':''].filter(Boolean)
  const lines:string[]=[]
  if(wish.intent==='CANCEL_POLICY'){
    const free=pool.filter(x=>x.room.policy.cancelConfirmed).length
    lines.push(!pool.length?'':free===pool.length?'Tất cả '+free+' phòng phù hợp đều cho hủy trước ngày nhận phòng.':free?free+'/'+pool.length+' phòng phù hợp cho hủy trước ngày nhận phòng, kể cả khi đã xác nhận.':
      'Các phòng này chỉ hủy được khi đơn còn chờ xác nhận.','Danh mục chưa ghi phí hủy. Bạn xem lại điều kiện trong báo giá trước khi đặt.')
  }else if(asked.length)lines.push('Mình tìm theo: '+asked.join(', ')+'.')
  if(narrowed&&!only.length){
    const n=new Set(pool.map(x=>x.room.hotelId)).size
    lines.push('Có '+n+' khách sạn đáp ứng và còn phòng.')
  }
  if(wish.missing.length)lines.push('TraVi chưa có dữ liệu về '+wish.missing.join(', ')+' nên mình chưa lọc phần này.')
  if(!offers.length&&!skip.size&&!found.items.length&&c.rooms)lines.push(noRooms(c.rooms,c.guests))
  else if(!offers.length)lines.push(skip.size?'Không còn phòng nào khác hợp nhu cầu này.':'Chưa có phòng trống hợp ngày, số khách và ngân sách hiện tại.')
  else if(asked.length&&!full.length)lines.push('Chưa có phòng đáp ứng đủ, đây là các phòng gần nhất với yêu cầu.')
  if(wish.cheapest&&!wish.another&&full.length&&previous?.shown.includes(full[0].card.room.id))lines.push(full[0].card.hotelName+' đã là giá thấp nhất với yêu cầu này.')
  if((near||wish.area)&&offers.length){
    const known=new Set(pool.map(x=>x.room.hotelId).filter(h=>spots.get(h)?.latitude!=null)).size,all=new Set(pool.map(x=>x.room.hotelId)).size
    if(known<all)lines.push('Mới đo được khoảng cách của '+known+'/'+all+' khách sạn.')
  }
  if(wish.capVnd!==null&&wish.capPer==='NIGHT'&&!/dem\b/.test(canonical(text))&&!previous?.wish.capVnd)lines.push('Nếu đó là ngân sách cả kỳ, bạn nhắn "toàn kỳ" nhé.')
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
