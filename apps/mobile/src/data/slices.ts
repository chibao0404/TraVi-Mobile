import {createSlice,type PayloadAction} from '@reduxjs/toolkit'
import type {Context} from '../core/session/session'
import {type Browse,type Filter,type Place,start} from '../domain/catalog'
import type {Near} from '../domain/criteria'
import type {Intent} from '../domain/pending-action'

export const initial:{checkIn:string,checkOut:string,guests:string,budgetTotalVnd:string,filters?:Filter,near?:Near,hotel?:{id:string,name:string,sale?:Place['sale']},locationId?:string,label?:string}={checkIn:'',checkOut:'',guests:'2',budgetTotalVnd:''}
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
