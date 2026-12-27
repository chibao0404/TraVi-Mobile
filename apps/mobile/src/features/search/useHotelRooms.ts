import {useEffect,useState} from 'react'
import {session} from '../../core/session/native'
import {browse} from '../../data/slices'
import {store} from '../../data/store'
import {type Combo,type HotelRoom,hotelRoomsSchema} from '../../domain/catalog'

/** Prices read again from the server when a room or hotel is opened, so the page never shows an old amount. */
export function useHotelRooms(contextId:string|undefined,hotelId:string|undefined,roomId:string|undefined,again:unknown){
  const [data,set]=useState<{hotelId:string,rooms:HotelRoom[],combos?:Combo[]}>()
  useEffect(()=>{
    if(!contextId||!hotelId)return
    let live=true
    void session.request<unknown>('contexts/'+contextId+'/hotels/'+hotelId+'/rooms').then(raw=>{
      const parsed=hotelRoomsSchema.safeParse(raw)
      if(live&&parsed.success)set({hotelId,rooms:parsed.data.rooms,combos:parsed.data.combos})
    }).catch(()=>{})
    return ()=>{live=false}
  },[contextId,hotelId,again])
  useEffect(()=>{store.dispatch(browse.actions.change({combos:data&&data.hotelId===hotelId?data.combos:undefined}))},[data,hotelId])
  const rooms=data&&data.hotelId===hotelId?data.rooms:undefined
  const open=rooms?.find(x=>x.room.id===roomId)
  useEffect(()=>{
    if(open)store.dispatch(browse.actions.change({offer:{roomId:open.room.id,price:open.offer?.price??null}}))
  },[open])
  return rooms
}
