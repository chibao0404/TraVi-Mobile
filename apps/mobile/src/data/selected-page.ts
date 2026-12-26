import {session} from '../core/session/native'
import type {Context} from '../core/session/session'
import {type Result,resultSchema} from '../domain/catalog'

export async function selectedPage(ctx:Context,ids:string[],live:()=>boolean,continuationTurnId?:string){
  let cursor:string|null=null,first:Result|undefined
  const seen=new Set<string>()
  do{
    if(!live()||session.context!==ctx)throw Error('obsolete')
    const raw:unknown=await session.request('contexts/'+ctx.id+'/search','POST',{expectedRevision:ctx.revision,cursor,limit:20,...(continuationTurnId&&!cursor?{continuationTurnId}:{})})
    const page:Result=resultSchema.parse(raw)
    if(session.context!==ctx||page.contextRevision!==ctx.revision||Date.parse(page.expiresAt)<=Date.now()||
       (first&&page.resultSetId!==first.resultSetId))throw Error('RESULT_SET_EXPIRED')
    if(!first)first=page
    else first.items.push(...page.items)
    if(ids.every(id=>first!.items.some(item=>item.room.id===id)))return first
    cursor=page.nextCursor
    if(cursor&&seen.has(cursor))break
    if(cursor)seen.add(cursor)
  }while(cursor)
  throw Error('ROOM_NOT_IN_RESULTS')
}
