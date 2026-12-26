import {createApi,fakeBaseQuery} from '@reduxjs/toolkit/query'
import {rememberPlaces} from '../core/places'
import {session} from '../core/session/native'
import {draft} from '../domain/criteria'

export const catalog=createApi({
  baseQuery:fakeBaseQuery<string>(),
  endpoints:build=>({
    locations:build.query<boolean,void>({
      async queryFn(){
        try{
          const r=await session.port.send('locations','GET',undefined,{},new AbortController().signal)
          if(r.ok){
            const items:Parameters<typeof rememberPlaces>[0]=(await r.json()).data.items
            rememberPlaces(items)
            if(items.some(x=>x.id===draft.locationId))return {data:true}
          }
        }catch{}
        return {error:'offline'}
      }
    })
  })
})
