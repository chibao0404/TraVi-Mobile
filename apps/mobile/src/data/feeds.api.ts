import {useEffect,useState} from 'react'
import {session} from '../core/session/native'
import {transport} from '../core/session/session'
import {type FlashFeed,flashSchema,type HomeItem,homePageSchema,homeSchema} from '../domain/catalog'
import {staysApi} from './stays.api'

type Scope={uid:string,generation:number}
/** Only the first page knows the hot list and whether the guest has a history. */
export type HomePage={personalized:boolean,hot:HomeItem[],items:HomeItem[],nextCursor:string|null}
/** Seconds a feed is shown again without asking the server. Sale places run out quickly, suggestions do not. */
export const fresh={home:60,deep:600,flash:15}
async function read<T>({uid,generation}:Scope,path:string,parse:(raw:unknown)=>T){
  const same=()=>session.port.uid()===uid&&session.generation===generation
  try{
    if(!same())throw Error('obsolete')
    const data=parse(await session.request<unknown>(path))
    if(!same())throw Error('obsolete')
    return {data}
  }catch(e){return {error:{code:transport(e)?'network':(e as Error)?.message??'invalid'}}}
}
/** Private feeds. They live in the same API as stays, so changing account clears them. */
export const feeds=staysApi.enhanceEndpoints({addTagTypes:['Home','Booking']}).injectEndpoints({
  endpoints:build=>({
    // The server fixes the order when the first page opens. Refreshing reads the pages already shown again, from a new order.
    home:build.infiniteQuery<HomePage,Scope,string>({
      infiniteQueryOptions:{initialPageParam:'',getNextPageParam:last=>last.nextCursor??undefined},
      queryFn:({queryArg,pageParam})=>pageParam?read(queryArg,'home/suggestions?cursor='+encodeURIComponent(pageParam),raw=>({personalized:false,hot:[],...homePageSchema.parse(raw)})):
        read(queryArg,'home',raw=>{const {recommended,...rest}=homeSchema.parse(raw);return {...rest,items:recommended}}),
      keepUnusedDataFor:600,
      // Saving a stay or booking changes the suggestions.
      providesTags:['Home','Booking',{type:'Stay',id:'LIST'}]
    }),
    flash:build.query<{feed:FlashFeed,offset:number},Scope>({
      queryFn:scope=>read(scope,'flash-sales',raw=>{
        const feed=flashSchema.parse(raw)
        return {feed,offset:Date.parse(feed.serverTime)-Date.now()}
      }),
      keepUnusedDataFor:600,
      providesTags:['Booking']
    })
  })
})
/** Who the feeds belong to. A first visitor gets a guest session here. */
function useScope(busy:boolean){
  const [,opened]=useState(0),[refused,refuse]=useState(false),[attempt,again]=useState(0)
  const uid=session.port.uid()??''
  useEffect(()=>{
    if(busy||uid)return
    let live=true
    refuse(false)
    session.guest().then(()=>{if(live)opened(n=>n+1)}).catch(()=>{if(live)refuse(true)})
    return ()=>{live=false}
  },[busy,uid,attempt])
  return {scope:{uid,generation:session.generation},skip:busy||!uid,refused,retry:(refetch:()=>unknown)=>{if(!uid)again(n=>n+1);else if(!busy)void refetch()}}
}
/** A cached feed stays visible while the app is busy, refreshing or offline. */
export function useFlash(busy:boolean){
  const {scope,skip,refused,retry}=useScope(busy)
  const {currentData,isError}=feeds.endpoints.flash.useQueryState(scope)
  const {refetch}=feeds.endpoints.flash.useQuerySubscription(scope,{skip,refetchOnMountOrArgChange:fresh.flash})
  return {data:currentData,failed:refused||isError,retry:()=>retry(refetch)}
}
/** The home page, one page of hotels at a time. */
export function useHome(busy:boolean){
  const {scope,skip,refused,retry}=useScope(busy)
  const {currentData,isError,isFetching,isFetchingNextPage,hasNextPage,error}=feeds.endpoints.home.useInfiniteQueryState(scope)
  const pages=currentData?.pages
  // Someone deep in the list comes back to the same hotels, not to a list in another order.
  const {refetch,fetchNextPage}=feeds.endpoints.home.useInfiniteQuerySubscription(scope,{skip,refetchOnMountOrArgChange:(pages?.length??0)>1?fresh.deep:fresh.home})
  const expired=(error as {code?:string}|undefined)?.code==='RESULT_SET_EXPIRED'
  return {pages,failed:refused||isError,loading:isFetchingNextPage||isFetching&&!!pages&&expired,more:hasNextPage,retry:()=>retry(refetch),
    /** Safe to call on every scroll event. A failed page waits for the guest, except when only its cursor is too old. */
    next(again=false){
      if(skip||isFetching||!hasNextPage||isError&&!expired&&!again)return
      if(expired)void refetch();else void fetchNextPage()
    }}
}
