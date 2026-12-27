import type {Prisma} from '@prisma/client'
import {imageUrl} from '../images/image-url.js'
import {inOrder} from './beds.js'

export const include={hotel:true,policy:true,roomAttribute:true,roomBed:true,roomImage:{where:{active:true},orderBy:{id:'asc'}}} as const
type Row=Prisma.RoomTypeGetPayload<{include:typeof include}>
export const place=({id,label,timezone,latitude,longitude,coverImageId}:Prisma.LocationGetPayload<object>)=>({id,label,timezone,latitude,longitude,coverImageId})
export const time=(d:Date)=>d.toISOString().slice(11,16)
export function room(r:Row){
  const {id,hotelId,name,description,capacity,version,active,policy}=r
  return {id,hotelId,name,description,capacity,version,active,demo:r.hotel.demo,
    policy:{...policy,cancelBeforeLocalTime:time(policy.cancelBeforeLocalTime)},
    beds:inOrder(r.roomBed),
    attributes:r.roomAttribute.map(({attribute,value,version,provenance})=>({attribute,value,version,provenance})),
    images:r.roomImage.map(({id,roomId,version,alt})=>({id,roomId,version,alt,url:imageUrl(id,version),urlExpiresAt:new Date(Date.now()+300000).toISOString()}))}
}
