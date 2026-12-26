import {staysApi} from '../sl03/api'
import {start,type Browse,type Filter} from '../sl02/model'
import { configureStore,createSlice,type PayloadAction } from '@reduxjs/toolkit'
import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query'
import type {Context,Intent} from './session'
import {session} from './native'
import {draft} from './session'
import {rememberPlaces} from './places'

export const initial:{checkIn:string,checkOut:string,guests:string,budgetTotalVnd:string,filters?:Filter,locationId?:string,label?:string}={checkIn:'',checkOut:'',guests:'2',budgetTotalVnd:''}
export const catalog=createApi({
  baseQuery:fakeBaseQuery<string>(),
  endpoints:build=>({
    locations:build.query<boolean,void>({
      async queryFn(){
        try{
          const r=await session.port.send('locations','GET',undefined,{},new AbortController().signal)
          if(r.ok){
            const items:{id:string,label?:string}[]=(await r.json()).data.items
            rememberPlaces(items)
            if(items.some(x=>x.id===draft.locationId))return {data:true}
          }
        }catch{}
        return {error:'offline'}
      }
    })
  })
})
const empty={localDraft:initial,serverContext:null as Context|null,syncStatus:'idle'}
export const search=createSlice({name:'search',initialState:empty,reducers:{
  edit:(state,a:PayloadAction<typeof initial>)=>{state.localDraft=a.payload},
  sync:(state,a:PayloadAction<{context:Context|null,status:string}>)=>{
    state.serverContext=a.payload.context
    state.syncStatus=a.payload.status
  },
  reset:()=>empty
}})
export const comparison=createSlice({name:'comparison',initialState:{
  ids:[] as string[],pending:null as Intent|null,scroll:0,resultSetId:'',fingerprint:''
},reducers:{
  choose:(state,a:PayloadAction<{ids:string[],fingerprint:string,resultSetId?:string}>)=>{state.resultSetId=a.payload.resultSetId??'';state.ids=a.payload.ids;state.fingerprint=a.payload.fingerprint},
  remember:(state,a:PayloadAction<Intent|null>)=>{state.pending=a.payload;state.scroll=a.payload?.scroll??0}
}})
export const browse=createSlice({name:'browse',initialState:start as Browse,reducers:{
  change:(state,a:PayloadAction<Partial<Browse>>)=>({...state,...a.payload}),
  clear:()=>start
}})
export const store=configureStore({
  reducer:{stayApi:staysApi.reducer,browse:browse.reducer,search:search.reducer,comparison:comparison.reducer,api:catalog.reducer},
  middleware:get=>get().concat(catalog.middleware,staysApi.middleware),
  devTools:false
})
// In-memory only, scoped to this authenticated generation.
const drafts=new Map<string,{form:typeof initial,revision?:number}>()
export function changeScope(origin?:import('./session').SearchOrigin,copy?:typeof initial){
  const current=store.getState().search.localDraft
  const key=session.origin?.id??''
  if(!session.origin?.roomId)drafts.set(key,{form:current,revision:session.origin?.revision})
  session.startNew(origin)
  const next=copy??scopeDraft(origin?.id??'',origin?.revision)??initial
  store.dispatch(search.actions.reset())
  store.dispatch(search.actions.edit(next))
  store.dispatch(browse.actions.clear())
  store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}))
  store.dispatch(comparison.actions.remember(null))
}
export function scopeDraft(id:string,revision?:number){
  const saved=drafts.get(id)
  return saved?.revision===revision?saved?.form:undefined
}
session.onReset=privateSession=>{
  if(privateSession){
    store.dispatch(search.actions.reset())
    store.dispatch(browse.actions.clear())
    store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}))
    store.dispatch(comparison.actions.remember(null))
  }
  drafts.clear()
  store.dispatch(staysApi.util.resetApiState())
  store.dispatch(search.actions.sync({context:null,status:'idle'}))
}
export type State=ReturnType<typeof store.getState>
