import {session} from '../core/session/native'
import {transport} from '../core/session/session'
import type {HotelRequest,PartnerRequest,PriceWatch,RequestKind} from '../domain/request'
import {staysApi} from './stays.api'

export type Scope={uid:string,generation:number}
export type Failure={code:string}
type List<T>={items:T[]}
/** The signed-in account. A changed account gets its own cache entries. */
export const scope=():Scope=>({uid:session.port.uid()??'',generation:session.generation})
async function call<T>({uid,generation}:Scope,path:string,method='GET',body?:unknown):Promise<{data:T}|{error:Failure}>{
  const same=()=>!!uid&&session.port.uid()===uid&&session.generation===generation
  try{
    if(!same())throw Error('obsolete')
    const data=await session.request<T>(path,method,body)
    if(!same())throw Error('obsolete')
    return {data}
  }catch(e){return {error:{code:transport(e)?'network':(e as Error)?.message??'invalid'}}}
}
/** Price watches and requests to the hotel. Same API as stays, so changing account clears them. */
export const support=staysApi.enhanceEndpoints({addTagTypes:['Watch','Request','Inbox']}).injectEndpoints({
  endpoints:build=>({
    watches:build.query<List<PriceWatch>,Scope>({queryFn:s=>call<List<PriceWatch>>(s,'price-watches'),providesTags:['Watch'],keepUnusedDataFor:600}),
    watch:build.mutation<PriceWatch,Scope&{roomId:string,checkIn:string,checkOut:string}>({
      queryFn:({roomId,checkIn,checkOut,...s})=>call<PriceWatch>(s,'price-watches','POST',{roomId,checkIn,checkOut}),invalidatesTags:['Watch']}),
    unwatch:build.mutation<List<PriceWatch>,Scope&{id:string}>({queryFn:({id,...s})=>call<List<PriceWatch>>(s,'price-watches/'+id,'DELETE'),invalidatesTags:['Watch']}),
    requests:build.query<List<HotelRequest>,Scope&{bookingId:string}>({queryFn:({bookingId,...s})=>call<List<HotelRequest>>(s,'bookings/'+bookingId+'/requests'),providesTags:['Request']}),
    ask:build.mutation<HotelRequest,Scope&{bookingId:string,kind:RequestKind,message:string,turnId:string|null}>({
      queryFn:({bookingId,kind,message,turnId,...s})=>call<HotelRequest>(s,'bookings/'+bookingId+'/requests','POST',{kind,message,turnId}),invalidatesTags:['Request']}),
    inbox:build.query<List<PartnerRequest>,Scope>({queryFn:s=>call<List<PartnerRequest>>(s,'partner/requests'),providesTags:['Inbox'],keepUnusedDataFor:600}),
    reply:build.mutation<HotelRequest,Scope&{id:string,accepted:boolean,reply:string}>({
      queryFn:({id,accepted,reply,...s})=>call<HotelRequest>(s,'partner/requests/'+id+'/answer','POST',{accepted,reply}),invalidatesTags:['Inbox']})
  })
})
export const {useWatchesQuery,useWatchMutation,useUnwatchMutation,useRequestsQuery,useAskMutation,useInboxQuery,useReplyMutation}=support
/** Seconds before a list is read again when its screen opens. */
export const fresh={watches:60,requests:15,inbox:15}
export const codeOf=(e:unknown)=>(e as Failure|undefined)?.code
