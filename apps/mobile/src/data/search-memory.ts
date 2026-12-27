import {session} from '../core/session/native'
import type {Context} from '../core/session/session'
import {formOf} from '../domain/criteria'
import {initial,search} from './slices'
import {store} from './store'

// The search a guest was making comes back after the app was closed: the form, and the conversation that goes with it.
// It is kept per account in the encrypted store, and removed with the other drafts at logout.
type Form=typeof initial
/** The needs of the conversation while an older hotel is open with its own dates and guests. */
export type Aside={contextId:string,opened:string,criteria:Context['criteria'],/** What the guest typed in the search form but had not searched yet. */draft:Form}
export const asideKey='chat.aside'
type Saved={form:Form,contextId?:string,revision?:number,aside?:Omit<Aside,'draft'>}
const delay=300,key=(uid:string)=>'draft.'+uid+'.search'
const owner=()=>{const uid=session.port?.uid?.();return uid?{uid,mark:uid+':'+session.generation}:undefined}
// Nothing is written before the saved search was read, or it would be replaced by an empty one.
let ready='',waiting:Pick<Saved,'contextId'|'revision'|'aside'>|undefined,timer:ReturnType<typeof setTimeout>|undefined

function snapshot():Saved|undefined{
  const ctx=session.context,scope=ctx?.scope
  // Searching inside a saved stay or a booking is a side path. The guest's own search stays as it was.
  if(session.origin||scope?.stayId||scope?.bookingId)return
  const form=store.getState().search.localDraft,held=session.privateCache.get(asideKey) as Aside|undefined
  if(!ctx)return {form,...waiting}
  const at={contextId:ctx.id,revision:ctx.revision}
  if(held?.contextId!==ctx.id)return {form,...at}
  const {draft,...aside}=held
  return {form:draft,...at,aside}
}
/** Writes the search now. Also used when the app goes to the background, where it can be closed at any moment. */
export function keepSearch(){
  clearTimeout(timer);timer=undefined
  const who=owner(),saved=who&&who.mark===ready?snapshot():undefined
  if(!who||!saved)return Promise.resolve()
  return session.savePrivate(who.uid,session.generation,key(who.uid),JSON.stringify(saved)).catch(()=>{})
}
const later=()=>{clearTimeout(timer);timer=setTimeout(()=>void keepSearch(),delay)}
let seen=store.getState().search
store.subscribe(()=>{
  const now=store.getState().search,changed=now.localDraft!==seen.localDraft||now.serverContext!==seen.serverContext
  seen=now
  if(changed)later()
})
const untouched=()=>JSON.stringify(store.getState().search.localDraft)===JSON.stringify(initial)
const usable=(x:any):x is Saved=>!!x?.form&&['checkIn','checkOut','guests','budgetTotalVnd'].every(k=>typeof x.form[k]==='string')
/** Dates that have passed cannot be searched. The place, guests and filters stay. */
function dropPast(){
  const form=store.getState().search.localDraft,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  if(form.checkIn&&form.checkIn<today)store.dispatch(search.actions.edit({...form,checkIn:'',checkOut:''}))
}
/** Fills the form from this phone, before any request, so it is right even without a connection. */
export async function recallForm(){
  const who=owner()
  if(!who||who.mark===ready||!session.port.load)return
  const raw=await session.port.load(key(who.uid)).catch(()=>null)
  if(owner()?.mark!==who.mark||ready===who.mark)return
  ready=who.mark;waiting=undefined
  // The guest already typed, or signed in with a search open: that one counts.
  if(!untouched()||session.context||session.origin){later();return}
  let saved:unknown
  try{saved=JSON.parse(raw??'null')}catch{}
  if(!usable(saved))return
  const {form,...rest}=saved
  if(rest.contextId)waiting=rest
  store.dispatch(search.actions.edit(form))
  if(!rest.contextId)dropPast()
}
/** Opens the same search on the server again, with its conversation. After a day the server has closed it and only the form remains. */
export async function recallContext(){
  const want=waiting,who=owner()
  if(!want?.contextId||session.context||session.origin)return
  const same=()=>waiting===want&&owner()?.mark===who?.mark&&!session.context&&!session.origin
  try{
    const live=await session.request<Context>('contexts/'+want.contextId)
    if(!same())return
    waiting=undefined
    if(live.id!==want.contextId||live.scope.stayId||live.scope.bookingId||live.expiresAt&&Date.parse(live.expiresAt)<=Date.now()){dropPast();return}
    session.context=live
    if(want.aside)session.privateCache.set(asideKey,{...want.aside,draft:store.getState().search.localDraft} satisfies Aside)
    // The app was closed after a change was accepted and before it was written here.
    else if(live.revision>(want.revision??0))store.dispatch(search.actions.edit(formOf(live.criteria)))
    store.dispatch(search.actions.sync({context:live,status:'ready'}))
  }catch(e){
    // Without a connection it is tried again at the next start.
    if(!same()||(e as Error).message!=='NOT_FOUND')return
    waiting=undefined
    dropPast();later()
  }
}
