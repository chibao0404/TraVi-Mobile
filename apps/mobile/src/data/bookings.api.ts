import {session} from '../core/session/native'
import {transport} from '../core/session/session'
import type {Booking,Quote} from '../domain/booking'
import {staysApi} from './stays.api'

export type Flow='quote'|'result'|'booking'
export type OpenFlow=(flow:Flow,id?:string,previous?:string)=>void
type Query={kind:Flow|'list',id?:string,uid:string,generation:number}
export const bookings=staysApi.enhanceEndpoints({addTagTypes:['Booking','Quote']}).injectEndpoints({
  endpoints:build=>({
    records:build.query<{items:Booking[],quote?:Quote,offset?:number,asOf?:string},Query>({
      async queryFn({kind,id,uid,generation}){
        function guard(){
          if(!uid||session.port.uid()!==uid||generation!==session.generation)throw Error('obsolete')
        }
        try{
          guard()
          if(kind==='list'){
            const items:Booking[]=[]
            let asOf:string|undefined
            let cursor:string|null=null
            do{
              const page:{items:Booking[],nextCursor:string|null}=await session.request('bookings?limit=50'+(cursor?'&cursor='+encodeURIComponent(cursor):''),'GET',undefined,undefined,t=>{asOf=t})
              guard()
              items.push(...page.items)
              cursor=page.nextCursor
            }while(cursor)
            return {data:{items,asOf}}
          }
          if(!id||!/^[0-9a-f-]{36}$/i.test(id))throw Error('NOT_FOUND')
          if(kind==='quote'){
            let offset=NaN
            const start=Date.now()
            const quote=await session.request<Quote>('quotes/'+id,'GET',undefined,undefined,time=>{offset=Date.parse(time)-start})
            guard()
            if(!Number.isFinite(offset)||quote.id!==id)throw Error('invalid')
            return {data:{quote,offset,items:[]}}
          }
          let asOf:string|undefined
          const row=await session.request<Booking>('bookings/'+id,'GET',undefined,undefined,t=>{asOf=t})
          guard()
          if(row.id!==id)throw Error('NOT_FOUND')
          return {data:{items:[row],asOf}}
        }catch(e){return {error:{code:transport(e)?'network':(e as Error).message}}}
      },
      providesTags:(_,__,arg)=>[arg.kind==='quote'?'Quote':'Booking']
    })
  })
})
