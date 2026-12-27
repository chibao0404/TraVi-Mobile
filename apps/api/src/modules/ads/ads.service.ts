import {Prisma} from '@prisma/client'
import {aboutHotels,cardFit,type RoomFit} from '../assistant/chat/highlights.js'
import type {rank} from '../catalog/ranking.js'

type Tx=Prisma.TransactionClient
type Card=Awaited<ReturnType<typeof rank>>[number]
export type Sponsored={campaignId:string,card:Card,fit?:RoomFit,clickedAt?:string,bookedAt?:string}
const running=()=>({active:true,startsAt:{lte:new Date()},endsAt:{gt:new Date()}})
/** Paid hotels stand first in an answer. The owner asks for two or three. Fewer show when fewer meet the guest's needs. */
const places=3

/** Up to three paid hotels, best fit first. Each must already match the guest's own criteria, so money buys the place and never the match. */
export async function sponsor(tx:Tx,eligible:Card[],why:(card:Card)=>string[]=()=>[]):Promise<Sponsored[]>{
  const seen=new Set<string>(),cards=eligible.filter(c=>!seen.has(c.room.hotelId)&&!!seen.add(c.room.hotelId))
  if(!cards.length)return []
  const paid=await tx.adCampaign.findMany({where:{...running(),hotelId:{in:cards.map(c=>c.room.hotelId)}},orderBy:{id:'asc'}})
  const chosen=cards.filter(c=>paid.some(p=>p.hotelId===c.room.hotelId)).slice(0,places),ids=chosen.map(c=>c.room.hotelId)
  if(!ids.length)return []
  const about=await aboutHotels(tx,ids)
  return chosen.map(card=>({campaignId:paid.find(p=>p.hotelId===card.room.hotelId)!.id,card,
    fit:cardFit(card.room.id,about.get(card.room.hotelId),why(card))}))
}
async function count(tx:Tx,id:string,field:'impressions'|'clicks'|'bookings'){
  const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
  const key={campaignId:id,date:today}
  await tx.adDaily.createMany({skipDuplicates:true,data:[key]})
  await tx.adDaily.update({where:{campaignId_date:key},data:{[field]:{increment:1}}})
}
/** Called in the transaction that publishes the answer. Returns the hotels to show: a campaign that just ended is dropped. */
export async function publishAds(tx:Tx,ads:Sponsored[]){
  const live=new Set((await tx.adCampaign.findMany({where:{...running(),id:{in:ads.map(a=>a.campaignId)}},select:{id:true}})).map(x=>x.id))
  // One fixed order, so two answers never wait for each other's counters.
  for(const id of [...live].sort())await count(tx,id,'impressions')
  return ads.filter(a=>live.has(a.campaignId))
}
const list=Prisma.sql`jsonb_array_elements(CASE WHEN jsonb_typeof(t.validated_response->'sponsored')='array' THEN t.validated_response->'sponsored' ELSE '[]'::jsonb END) WITH ORDINALITY a(ad,n)`
type Place={id:string,n:number,campaign:string}
/** The mark lives on the owner's own turn and is erased with it. Only the first one counts. */
async function mark(tx:Tx,row:Place|undefined,field:'clickedAt'|'bookedAt',counter:'clicks'|'bookings'){
  if(!row)return
  const path=['sponsored',String(row.n),field]
  if(await tx.$executeRaw`UPDATE conversation_turn SET validated_response=jsonb_set(validated_response,${path}::text[],to_jsonb(now()::text))
    WHERE id=${row.id}::uuid AND validated_response#>${path}::text[] IS NULL`)await count(tx,row.campaign,counter)
}
/** Counts one tap per paid hotel in an answer. */
export async function clickAd(tx:Tx,ownerId:string,turnId:string,campaignId:string){
  const [row]=await tx.$queryRaw<Place[]>`SELECT t.id,(a.n-1)::int AS n,a.ad->>'campaignId' AS campaign FROM conversation_turn t,${list}
    WHERE t.id=${turnId}::uuid AND t.owner_id=${ownerId}::uuid AND t.state='COMPLETED' AND t.expires_at>now() AND a.ad->>'campaignId'=${campaignId}`
  await mark(tx,row,'clickedAt','clicks')
}
/** A booking of a paid hotel within a day of the tap counts once for its campaign. */
export async function bookedAd(tx:Tx,ownerId:string,hotelId:string){
  const [row]=await tx.$queryRaw<Place[]>`SELECT t.id,(a.n-1)::int AS n,a.ad->>'campaignId' AS campaign FROM conversation_turn t,${list}
    WHERE t.owner_id=${ownerId}::uuid AND t.state='COMPLETED' AND a.ad#>>'{card,room,hotelId}'=${hotelId} AND a.ad->'bookedAt' IS NULL
      AND (a.ad->>'clickedAt')::timestamptz>now()-interval '1 day'
    ORDER BY t.created_at DESC LIMIT 1`
  await mark(tx,row,'bookedAt','bookings')
}
