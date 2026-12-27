import {configureStore} from '@reduxjs/toolkit'
import {session} from '../core/session/native'
import {catalog} from './locations.api'
import {browse,comparison,initial,search} from './slices'
import {staysApi} from './stays.api'

export const store=configureStore({
  reducer:{stayApi:staysApi.reducer,browse:browse.reducer,search:search.reducer,comparison:comparison.reducer,api:catalog.reducer},
  // These two checks run in development only and read the whole state after every action, up to 67 ms on the phone.
  middleware:get=>get({serializableCheck:false,immutableCheck:false}).concat(catalog.middleware,staysApi.middleware),
  devTools:false
})
/** Name and photo of a room for lists. Quotes and bookings always check the room again on the server. */
export const roomInfo=(id:string)=>store.dispatch(catalog.endpoints.room.initiate(id,{subscribe:false})).unwrap()
/** The city list, read once and then reused by the search sheet and onboarding. */
export const cityList=()=>store.dispatch(catalog.endpoints.cities.initiate(undefined,{subscribe:false})).unwrap()
// In-memory only, scoped to this authenticated generation.
const drafts=new Map<string,{form:typeof initial,revision?:number}>()
export function changeScope(origin?:import('../core/session/session').SearchOrigin,copy?:typeof initial){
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
