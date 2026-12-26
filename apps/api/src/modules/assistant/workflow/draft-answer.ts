import {randomUUID} from 'node:crypto'

/** Collects an answer together with the evidence behind each fact in it. */
export function draftAnswer(id:string,revision:number,intent:{status:string,summary:string}){
  const out:any={turnId:id,contextRevision:revision,status:intent.status,summary:intent.summary,evidenceRefs:[],roomCards:[],
    resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]}
  function evidence(kind:string,resourceId:string,version:number|null,excerpt:string,observedAt=new Date().toISOString()){
    const key=randomUUID()
    out.evidenceRefs.push(key)
    out.evidence.push({id:key,kind,resourceId,version,excerpt,observedAt})
  }
  const action=(type:string,resourceId:string|null,label:string)=>{out.actions.push({type,resourceId,label})}
  function clarify(summary:string){out.status='NEEDS_INPUT';out.summary=summary}
  return {out,evidence,action,clarify}
}
export type Draft=ReturnType<typeof draftAnswer>
