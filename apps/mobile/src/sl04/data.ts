import {transport} from '../sl01/session'
import {session} from '../sl01/native'
import {staysApi} from '../sl03/api'
import type {Stay} from '../sl03/Stays'
import {Journal,requestId,type Quote,type Booking} from './journal'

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
            let cursor:string|null=null
            do{
              const page:{items:Booking[],nextCursor:string|null}=await session.request('bookings?limit=50'+(cursor?'&cursor='+encodeURIComponent(cursor):''))
              guard()
              items.push(...page.items)
              cursor=page.nextCursor
            }while(cursor)
            return {data:{items}}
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
export async function issueQuote(roomId:string,open:OpenFlow,old?:Quote){
  const ctx=session.context
  if(!ctx||!roomId)throw Error('CONTEXT_STALE')
  const journal=new Journal(session)
  const origin=session.origin
  const stayId=origin&&!origin.update?origin.id:null
  try{
    if(await journal.read())return open('result')
    if(ctx.scope.stayId!==stayId)throw Error('CONTEXT_STALE')
    const expectedStayRevision=stayId?origin!.revision:null
    if(stayId){
      const latest=await session.request<Stay>('stays/'+stayId)
      if(latest.id!==stayId||latest.revision!==expectedStayRevision)throw Error('VERSION_STALE')
    }
    if(ctx!==session.context||origin!==session.origin)throw Error('CONTEXT_STALE')
    if(old&&old.stayRevision!==expectedStayRevision)throw Error('VERSION_STALE')
    const q=await journal.send({operation:'CREATE_QUOTE',key:requestId(),body:{
      roomId,contextId:ctx.id,contextRevision:ctx.revision,stayId,expectedStayRevision}})
    open('quote',q.id,old?.id)
  }catch(e){
    if(await journal.read())return open('result')
    throw e
  }
}
