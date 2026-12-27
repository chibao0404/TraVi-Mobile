import type {PrismaClient} from '@prisma/client'
import {privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'

/** One earlier exchange as the model reads it: the guest's words, and what TraVi showed. */
export type Said={guest:string,travi?:string}
type Shown={hotelName:string}
type Answer={status?:string,summary?:string,roomCards?:Shown[],sponsored?:{card:Shown}[],
  trip?:{plan:{label:string,lodging:Shown|null,days:{items:{place:{name:string}|null}[]}[]}}}
// The request limit counts one token per two bytes. This keeps a long conversation from pushing out the lists.
const room=12000,most=5000
const size=(x:unknown)=>Buffer.byteLength(JSON.stringify(x))
/** Names only. Prices, ids, orders and which hotel paid stay on the server. */
function shown(a:Answer|null):string|undefined{
  if(!a)return
  if(a.trip)return 'Lịch trình '+a.trip.plan.label+(a.trip.plan.lodging?', khách sạn '+a.trip.plan.lodging.hotelName:'')+'. '+
    a.trip.plan.days.map((d,i)=>'Ngày '+(i+1)+': '+d.items.flatMap(x=>x.place?.name??[]).join(', ')).join('. ')
  const names=[...new Set([...(a.sponsored??[]).map(x=>x.card),...a.roomCards??[]].map(x=>x.hotelName))]
  if(names.length)return 'Đã gợi ý: '+names.map((n,i)=>(i+1)+'. '+n).join('; ')
  // A question from TraVi explains a short reply such as "15/1".
  return a.status==='NEEDS_INPUT'&&a.summary&&!/₫/.test(a.summary)?a.summary.slice(0,200):undefined
}
/** The conversation so far, oldest first. When it is too long the oldest part is left out. */
export async function earlier(db:PrismaClient,t:{id:string,ownerId:string,contextId:string},request:object):Promise<Said[]>{
  const rows=await db.conversationTurn.findMany({where:{ownerId:t.ownerId,contextId:t.contextId,state:'COMPLETED',id:{not:t.id},expiresAt:{gt:new Date()}},
    orderBy:[{createdAt:'desc'},{id:'desc'}],take:40,select:{userText:true,validatedResponse:true}})
  const kept:Said[]=[]
  let left=Math.min(most,room-size(request))
  for(const row of rows){
    if(!row.userText||privateText(row.userText))continue
    const travi=shown(row.validatedResponse as Answer|null),said:Said={guest:row.userText.trim().slice(0,300),...(travi&&!privateText(travi)?{travi}:{})}
    // The app sends a message again after it changed the city or dates.
    if(kept.at(-1)?.guest===said.guest&&!said.travi)continue
    left-=size(said)+1
    if(left<0)break
    kept.push(said)
  }
  return kept.reverse()
}
/** "chỗ đó", "khách sạn thứ hai", "như lúc nãy": the message points back at something said before. */
export const refers=(text:string)=>/\b(?:do|nay|kia|ay|thu (?:\d+|nhat|hai|ba|tu|nam|sau)|dau tien|cuoi cung|dau|cuoi|vua (?:roi|nay|goi y|xem)|luc nay|luc dau|hoi nay|ban nay|o tren|truoc do|cu)\b/.test(normalize(text))
const common=/^(?:hotel|khach|resort|homestay|villa|spa|boutique|luxury|grand|the|and|sao|phong|quan|nha|cho|cafe|coffee)$/
/** Drops a name the model took from the history although this message neither names it nor points back. */
export function meant(text:string,history:Said[]|undefined,name:string|undefined){
  if(!name||!history?.length||refers(text)||!history.some(h=>h.travi?.includes(name)||h.guest.includes(name)))return true
  const words=new Set(normalize(text).split(/[^a-z0-9]+/))
  return normalize(name).split(/[^a-z0-9]+/).some(w=>w.length>2&&!common.test(w)&&words.has(w))
}
