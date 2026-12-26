import type {PrismaClient} from '@prisma/client'
import type {PgBoss} from 'pg-boss'
import {transaction} from '../../core/transaction.js'
import {type Mode,transition} from './booking-lifecycle.js'

type Event={eventId:string,version:number}
type Claim={id:string,aggregate_version:number,attempt_count:number,event_type:string}
const resolveQueue='booking.resolve',changeQueue='booking.changed'
const known=(value:string):value is Mode=>['AUTO_CONFIRM','AUTO_REJECT','MANUAL_TIMEOUT'].includes(value)
/** Tests can force one answer for every booking. Otherwise each hotel decides through hotel.booking_mode. */
export function scenario(value=process.env.SL04_RESOLUTION):Mode|undefined{
  if(value!==undefined&&!known(value))throw Error('Invalid SL04_RESOLUTION')
  return value
}
async function hotelMode(db:PrismaClient,bookingId:string){
  const {roomType}=await db.booking.findUniqueOrThrow({where:{id:bookingId},select:{roomType:{select:{hotel:{select:{bookingMode:true}}}}}})
  if(!known(roomType.hotel.bookingMode))throw Error('Invalid booking_mode')
  return roomType.hotel.bookingMode
}

export async function dispatch(db:PrismaClient,send:(queue:string,data:Event)=>Promise<string|null>){
  // Claim and commit in a single statement. Attempt number fences a late dispatcher.
  const claims=await db.$queryRaw<Claim[]>`WITH candidates AS (
    SELECT id FROM outbox WHERE event_type IN ('booking.created','booking.changed') AND dispatched_at IS NULL
      AND (lease_until IS NULL OR lease_until<=clock_timestamp())
    ORDER BY occurred_at,id LIMIT 20 FOR UPDATE SKIP LOCKED)
    UPDATE outbox o SET attempt_count=attempt_count+1,lease_until=clock_timestamp()+interval '30 seconds'
    FROM candidates c WHERE o.id=c.id RETURNING o.id,o.aggregate_version,o.attempt_count,o.event_type`
  for(const row of claims){
    const queued=await send(row.event_type==='booking.created'?resolveQueue:changeQueue,{eventId:row.id,version:row.aggregate_version})
    if(!queued)continue
    await db.outbox.updateMany({where:{id:row.id,attemptCount:row.attempt_count,dispatchedAt:null},data:{dispatchedAt:new Date(),leaseUntil:null}})
  }
}
export async function consume(db:PrismaClient,event:Event,forced?:Mode){
  const row=await db.outbox.findUniqueOrThrow({where:{id:event.eventId}})
  if(row.aggregateVersion!==event.version)return
  if(row.eventType==='booking.created'){
    const mode=forced??await hotelMode(db,row.aggregateId)
    await transaction(db,tx=>transition(tx,row.aggregateId,row.aggregateVersion,mode))
  }else if(row.eventType==='booking.changed'){
    // A replay can only cause a refetch. The API resolves ownership from the committed row.
    await db.$queryRaw`SELECT pg_notify('travi_booking',${JSON.stringify({id:row.aggregateId,version:row.aggregateVersion})})::text`
  }
}
export async function sweep(db:PrismaClient){
  const due=await db.$queryRaw<{id:string,version:number}[]>`SELECT id,version FROM booking WHERE status='PENDING'
    AND pending_expires_at<=clock_timestamp() ORDER BY pending_expires_at,id`
  for(const b of due)await transaction(db,tx=>transition(tx,b.id,b.version,'MANUAL_TIMEOUT'))
}
export async function startJobs(db:PrismaClient,boss:PgBoss,mode=scenario()){
  for(const name of [resolveQueue,changeQueue]){
    await boss.createQueue(name,{retryLimit:3,retryDelay:2,retryBackoff:true})
    await boss.work<Event>(name,{pollingIntervalSeconds:1},async jobs=>{
      for(const job of jobs)await consume(db,job.data,mode)
    })
  }
  await boss.createQueue('booking.expire',{retryLimit:3,retryDelay:3})
  await boss.work('booking.expire',async()=>sweep(db))
  await boss.schedule('booking.expire','* * * * *')
  await sweep(db)
  let active=false
  const tick=async()=>{
    if(active)return
    active=true
    try{await dispatch(db,(name,data)=>boss.send(name,data,{startAfter:name===resolveQueue?4:0,retryLimit:3,retryDelay:2,retryBackoff:true}))}
    catch{console.warn('Booking dispatch paused until next lease')}
    finally{active=false}
  }
  await tick()
  const timer=setInterval(tick,1000)
  return ()=>clearInterval(timer)
}
