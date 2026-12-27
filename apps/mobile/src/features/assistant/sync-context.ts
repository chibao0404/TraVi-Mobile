import {session} from '../../core/session/native'
import type {Context} from '../../core/session/session'
import {browse,comparison,search} from '../../data/slices'
import {type Aside,asideKey} from '../../data/search-memory'
import {store} from '../../data/store'
import {signature} from '../../domain/catalog'
import {formOf} from '../../domain/criteria'

/** Copies a confirmed context into the search form and drops results that belong to the old one. */
export function sync(ctx:Context){
 store.dispatch(search.actions.edit(formOf(ctx.criteria)))
 store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
 store.dispatch(browse.actions.clear())
 store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}))
}

const key=asideKey
export const borrowed=()=>session.privateCache.has(key)
async function change(ctx:Context,criteria:Context['criteria'],live:()=>boolean){
 const next=await session.request<Context>('contexts/'+ctx.id,'PATCH',{expectedRevision:ctx.revision,criteria,scope:ctx.scope,source:'FORM',proposalId:null})
 if(!live()||session.context!==ctx||next.id!==ctx.id||signature(next.criteria)!==signature(criteria))throw Error('obsolete')
 session.context=next;sync(next)
 session.privateCache.set('chat.seenRevision.'+next.id,next.revision)
 return next
}
/** Searches with the needs of an older answer. What the guest asks for now is kept aside. */
export async function borrowNeeds(ctx:Context,criteria:Context['criteria'],live:()=>boolean){
 const held=session.privateCache.get(key) as Aside|undefined
 const kept=held?.contextId===ctx.id&&held.opened===signature(ctx.criteria)?held:{criteria:ctx.criteria,draft:store.getState().search.localDraft}
 const next=signature(criteria)===signature(ctx.criteria)?ctx:await change(ctx,criteria,live)
 if(next===ctx)sync(ctx)
 session.privateCache.set(key,{contextId:ctx.id,opened:signature(criteria),criteria:kept.criteria,draft:kept.draft} satisfies Aside)
 return next
}
/** Puts the needs of the conversation back, unless the guest changed them since. */
export async function returnNeeds(ctx:Context,live:()=>boolean){
 const held=session.privateCache.get(key) as Aside|undefined
 if(!held)return
 if(held.contextId!==ctx.id||held.opened!==signature(ctx.criteria)){session.privateCache.delete(key);return}
 const same=signature(held.criteria)===held.opened,next=same?undefined:await change(ctx,held.criteria,live)
 session.privateCache.delete(key)
 store.dispatch(search.actions.edit(held.draft))
 return next
}
