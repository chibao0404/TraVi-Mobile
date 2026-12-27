import {hydrate,session} from '../core/session/native'
import {catalog} from '../data/locations.api'
import {recallContext,recallForm} from '../data/search-memory'
import {store} from '../data/store'

// Tabs remount Shell. A verified session shows its content at once and revalidates behind it.
// Tabs opened during that check share it, so an expired session still reaches the visible one.
type Start={generation:number,uid?:string}
let started:Start|undefined,starting:Start&{work:Promise<void>}|undefined
const current=(at?:Start)=>!!at&&at.generation===session.generation&&at.uid===session.port.uid()
/** This guest was already checked in this session, so a new tab may show its content at once. */
export const verified=()=>current(started)
export function start(){
  if(starting&&current(starting))return starting.work
  const work=(async()=>{
    await hydrate(recallForm)
    await recallForm()
    await Promise.all([recallContext(),store.dispatch(catalog.endpoints.locations.initiate(undefined,{subscribe:false,forceRefetch:true})).unwrap()])
    started={generation:session.generation,uid:session.port.uid()}
  })()
  const mine={generation:session.generation,uid:session.port.uid(),work}
  starting=mine
  const done=()=>{if(starting===mine)starting=undefined}
  work.then(done,done)
  return work
}
