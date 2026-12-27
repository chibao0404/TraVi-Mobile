import type {Prisma} from '@prisma/client'

export type Tx=Prisma.TransactionClient
const horizonNights=30

/** Lowest nightly total per room over the next 30 nights that still have stock. All rooms without ids. */
export const nightlyPrices=(tx:Tx,ids:string[]|null=null)=>tx.$queryRaw<{roomId:string,nightly:bigint}[]>`
  SELECT r.room_id AS "roomId", min(r.base_vnd+r.tax_vnd+r.fee_vnd)::bigint AS nightly
  FROM rate_day r JOIN inventory_day i ON i.room_id=r.room_id AND i.date=r.date,
    (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today) d
  WHERE r.date>=d.today AND r.date<d.today+${horizonNights}::int AND i.capacity>i.held+i.confirmed AND (${ids}::uuid[] IS NULL OR r.room_id=ANY(${ids}::uuid[]))
  GROUP BY r.room_id`
/** Real activity by everyone in the last 7 days. Only totals per hotel leave this query. */
export const weeklyActivity=(tx:Tx)=>tx.$queryRaw<{hotelId:string,bookings:number,saves:number}[]>`
  SELECT h.hotel_id AS "hotelId", sum(h.b)::int AS bookings, sum(h.s)::int AS saves FROM (
    SELECT t.hotel_id, count(*) AS b, 0 AS s FROM booking b JOIN room_type t ON t.id=b.room_id
      WHERE b.status IN ('PENDING','CONFIRMED') AND b.created_at>now()-interval '7 days' GROUP BY t.hotel_id
    UNION ALL
    SELECT t.hotel_id, 0, count(DISTINCT s.owner_id) FROM stay s JOIN stay_candidate c ON c.stay_id=s.id JOIN room_type t ON t.id=c.room_id
      WHERE s.deleted_at IS NULL AND s.updated_at>now()-interval '7 days' GROUP BY t.hotel_id
  ) h GROUP BY h.hotel_id`
