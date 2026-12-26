import type {Context} from '../../core/session/session'
import {browse,comparison,search} from '../../data/slices'
import {store} from '../../data/store'
import {formOf} from '../../domain/criteria'

/** Copies a confirmed context into the search form and drops results that belong to the old one. */
export function sync(ctx:Context){
 store.dispatch(search.actions.edit(formOf(ctx.criteria)))
 store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
 store.dispatch(browse.actions.clear())
 store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}))
}
