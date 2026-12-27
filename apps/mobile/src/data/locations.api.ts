import {createApi,fakeBaseQuery} from '@reduxjs/toolkit/query'
import {rememberPlaces} from '../core/places'
import {session} from '../core/session/native'
import {type Room,locations} from '../domain/catalog'
import {draft} from '../domain/criteria'

export type City={id:string,label:string,coverImageId?:string|null}
export type RoomInfo={room:Room,hotel:string}
/** The server sends at most 50 cities at a time. */
async function everyCity(){
  const all:City[]=[]
  for(let cursor:string|null='';cursor!==null;){
    const r=await session.port.send('locations?limit=50'+(cursor&&'&cursor='+encodeURIComponent(cursor)),'GET',undefined,{},new AbortController().signal)
    if(!r.ok)throw Error('network')
    const data=(await r.json()).data
    locations.parse(data)
    // The parsed copy drops the cover image, so keep the rows as they came.
    all.push(...data.items)
    cursor=data.nextCursor??null
  }
  rememberPlaces(all as Parameters<typeof rememberPlaces>[0])
  return all.sort((a,b)=>a.label.localeCompare(b.label,'vi'))
}
/** Public data that rarely changes. It holds no price or stock, so it may be reused for a while. */
export const catalog=createApi({
  baseQuery:fakeBaseQuery<string>(),
  endpoints:build=>({
    locations:build.query<boolean,void>({
      async queryFn(){
        try{
          if((await everyCity()).some(x=>x.id===draft.locationId))return {data:true}
        }catch{}
        return {error:'offline'}
      }
    }),
    cities:build.query<City[],void>({
      async queryFn(){
        try{
          return {data:await everyCity()}
        }catch{return {error:'offline'}}
      },
      keepUnusedDataFor:1800
    }),
    room:build.query<RoomInfo,string>({
      async queryFn(id){
        try{
          const room=await session.request<Room>('rooms/'+id)
          const hotel=await session.request<{id:string,name:string}>('hotels/'+room.hotelId)
          if(room.id!==id||hotel.id!==room.hotelId)throw Error('invalid')
          return {data:{room,hotel:hotel.name}}
        }catch{return {error:'offline'}}
      },
      keepUnusedDataFor:1800
    })
  })
})
