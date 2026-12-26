import {createApi,fakeBaseQuery} from '@reduxjs/toolkit/query/react'
import {session} from '../core/session/native'
import {transport} from '../core/session/session'
import type {Stay} from '../domain/stay'

type Scope={uid:string,generation:number}
type Page={items:Stay[],nextCursor:string|null}
const guard=(scope:Scope)=>{
  if(!scope.uid||session.port.uid()!==scope.uid||session.generation!==scope.generation)throw Error('obsolete')
}
function failure(e:unknown){return {error:{code:transport(e)?'network':(e as Error)?.message??'invalid'}}}
export const staysApi=createApi({
  reducerPath:'stayApi',baseQuery:fakeBaseQuery<{code:string}>(),tagTypes:['Stay'],
  endpoints:build=>({
    list:build.query<Stay[],Scope>({
      async queryFn(scope){
        try{
          const items:Stay[]=[]
          let cursor:string|null=null
          do{
            guard(scope)
            const page:Page=await session.request('stays?limit=50'+(cursor?'&cursor='+cursor:''))
            guard(scope)
            items.push(...page.items)
            cursor=page.nextCursor
          }while(cursor)
          return {data:items}
        }catch(e){return failure(e)}
      },
      providesTags:rows=>[{type:'Stay',id:'LIST'},...(rows??[]).map(row=>({type:'Stay' as const,id:row.id}))]
    }),
    detail:build.query<Stay,Scope&{id:string}>({
      async queryFn(scope){
        try{
          guard(scope)
          const data=await session.request<Stay>('stays/'+scope.id)
          guard(scope)
          if(data.id!==scope.id)throw Error('NOT_FOUND')
          return {data}
        }catch(e){return failure(e)}
      },
      providesTags:(_,__,{id})=>[{type:'Stay',id}]
    })
  })
})
export const invalidate=(id:string)=>staysApi.util.invalidateTags([{type:'Stay',id},{type:'Stay',id:'LIST'}])
