import type {Prisma} from '@prisma/client'
import type {rank} from '../catalog/ranking.js'

type Tx=Prisma.TransactionClient
type Card=Awaited<ReturnType<typeof rank>>[number]
export type Sponsored={campaignId:string,card:Card,clickedAt?:string,bookedAt?:string}
const running=()=>({active:true,startsAt:{lte:new Date()},endsAt:{gt:new Date()}})

/** One paid hotel at most. It must already match the guest's own criteria, so money never beats fit.
 * The normal results stay in their own order, and a hotel shown there is not advertised again. */
export async function sponsor(tx:Tx,eligible:Card[],shown:string[]):Promise<Sponsored|null>{
  const cards=eligible.filter(c=>!shown.includes(c.room.hotelId))
  if(!cards.length)return null
  const paid=await tx.adCampaign.findMany({where:{...running(),hotelId:{in:cards.map(c=>c.room.hotelId)}},orderBy:{id:'asc'}})
  const card=cards.find(c=>paid.some(p=>p.hotelId===c.room.hotelId))
  return card?{campaignId:paid.find(p=>p.hotelId===card.room.hotelId)!.id,card}:null
}
async function count(tx:Tx,id:string,field:'impressions'|'clicks'|'bookings'){
  const [{today}]=await tx.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
  const key={campaignId:id,date:today}
  await tx.adDaily.createMany({skipDuplicates:true,data:[key]})
  await tx.adDaily.update({where:{campaignId_date:key},data:{[field]:{increment:1}}})
}
/** Called in the transaction that publishes the answer. A campaign that just ended is dropped. */
export async function publishAd(tx:Tx,ad:Sponsored){
  if(!await tx.adCampaign.count({where:{...running(),id:ad.campaignId}}))return false
  await count(tx,ad.campaignId,'impressions')
  return true
}
/** Counts one tap per answer. The mark lives on the owner's own turn and is erased with it. */
export async function clickAd(tx:Tx,ownerId:string,turnId:string){
  const rows=await tx.$queryRaw<{campaign:string}[]>`UPDATE conversation_turn
    SET validated_response=jsonb_set(validated_response,'{sponsored,clickedAt}',to_jsonb(now()::text))
    WHERE id=${turnId}::uuid AND owner_id=${ownerId}::uuid AND state='COMPLETED' AND expires_at>now()
      AND validated_response->'sponsored'->>'campaignId' IS NOT NULL AND validated_response->'sponsored'->'clickedAt' IS NULL
    RETURNING validated_response->'sponsored'->>'campaignId' AS campaign`
  if(rows.length)await count(tx,rows[0].campaign,'clicks')
}
/** A booking of the advertised hotel within a day of the tap counts once for its campaign. */
export async function bookedAd(tx:Tx,ownerId:string,hotelId:string){
  const rows=await tx.$queryRaw<{campaign:string}[]>`UPDATE conversation_turn
    SET validated_response=jsonb_set(validated_response,'{sponsored,bookedAt}',to_jsonb(now()::text))
    WHERE id=(SELECT id FROM conversation_turn WHERE owner_id=${ownerId}::uuid AND state='COMPLETED'
      AND validated_response#>>'{sponsored,card,room,hotelId}'=${hotelId} AND validated_response->'sponsored'->'bookedAt' IS NULL
      AND (validated_response->'sponsored'->>'clickedAt')::timestamptz>now()-interval '1 day'
      ORDER BY created_at DESC LIMIT 1)
    RETURNING validated_response->'sponsored'->>'campaignId' AS campaign`
  if(rows.length)await count(tx,rows[0].campaign,'bookings')
}
