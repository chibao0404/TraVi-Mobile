import {shownCards} from '../chat/card-answer.js'
import type {PrismaClient} from '@prisma/client'
import {isDeepStrictEqual} from 'node:util'
import {decide} from '../action/action-adapter.js'
import {authorize,type Diagnose,fixtureSelection,privateText,refused} from '../intent/intent.js'
import type {FixtureModel} from '../model/model-gateway.js'
import type {FollowUp} from './follow-up.js'
import type {Plan} from './rule-plan.js'
import type {Turn} from './turn-state.js'

/** Planning through an installed evaluation transport. The model proposes, authorize or decide has the last word. */
export async function semanticPlan(db:PrismaClient,model:FixtureModel,turn:Turn,{linked,parent}:FollowUp):Promise<Plan|null>{
  const {id,ownerId,contextId,revision,request,criteria:c,scope,independent,dispatch,actionMode,phase}=turn
  let referencedSet:string|undefined,originTurn:string|undefined
  let decision=refused
  if(!privateText(request.text)){
    const recent=linked&&(!request.resultSetId||actionMode)?await db.conversationTurn.findMany({where:{contextId,ownerId,state:'COMPLETED',expiresAt:{gt:new Date()}},
      orderBy:[{createdAt:'desc'},{id:'desc'}],take:4,select:{id:true,validatedResponse:true,createdAt:true,contextRevision:true}}):[]
    // Bind only the visible cards. Never expose or replace a stale explicit set with history.
    const latest=recent.find(({validatedResponse:r}:any)=>r?.displayV1?.result||r?.resultSetId)
    const response=latest?.validatedResponse as any
    const page=response?.displayV1?.result
    // A confirmed continuation belongs to its ACK revision, not the prompting turn.
    const displayRevision=page?response.displayV1.ackRevision:latest?.contextRevision
    const previousId=latest&&displayRevision===revision&&Date.now()-latest.createdAt.getTime()<300000?
      page?.resultSetId??response?.resultSetId:null
    // S15 can retain the Browse page ID when replying to a later chat result.
    // Only the chat result can supply aliases. Both sets must still agree in order.
    const setId=actionMode&&previousId?previousId:request.resultSetId??previousId
    const binding=setId?await db.resultSet.findFirst({where:{id:setId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}}):null
    if(actionMode&&request.resultSetId&&request.resultSetId!==setId){
      const browse=await db.resultSet.findFirst({where:{id:request.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}})
      if(!browse||!binding||!isDeepStrictEqual(browse.roomIds,binding.roomIds))throw Error('NOT_VISIBLE')
    }
    const members=Array.isArray(binding?.roomIds)?binding.roomIds.filter((v):v is string=>typeof v==='string'):[]
    // A valid Search page establishes scope, not proof of which cards the user saw.
    if(actionMode&&setId&&!binding)throw Error('NOT_VISIBLE')
    const visible:string[]=actionMode&&!previousId?[]:previousId?(page?.items??shownCards(response)).map((x:any)=>x.room.id):members
    const ids=visible.every(id=>members.includes(id))&&new Set(visible).size===visible.length?visible.slice(0,3):[]
    const rooms=ids.length?await db.roomType.findMany({where:{id:{in:ids},active:true,hotel:{locationId:c.locationId}},select:{id:true,name:true}}):[]
    const bound=ids.map(id=>rooms.find(room=>room.id===id)).filter((r):r is {id:string,name:string}=>!!r)
    if(ids.length!==bound.length||bound.some(r=>privateText(r.name)||r.name.length>80))throw Error('UNSAFE_BINDING')
    const source=bound.length?previousId?'PREVIOUS':'CURRENT':'NONE'
    const timezone='Asia/Ho_Chi_Minh'
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone}).format(Date.now())
    const input={version:'plan-context-v3',today,timezone,scope:scope.bookingId?'Y':scope.stayId?'X':'N',
      criteria:{arrival:c.checkIn,departure:c.checkOut,guests:c.guests,total:c.budgetTotalVnd,sort:c.sort,mandatory:c.mandatory,preferences:c.preferences?.map(({attribute,value}:any)=>({attribute,value}))},
      parent:null,recent:[],...(source==='NONE'?{}:{binding:source}),
      aliases:bound.map(({name},i)=>({alias:'r'+(i+1),label:name})),text:request.text}
    const proposal=await model.call('planner',id,ownerId,revision,input,()=>phase('PLANNING'),dispatch)
    if(actionMode){
      const current=await phase('PLANNING')
      if(!current)return null
      const now=Date.now()
      const binding={owner:ownerId,scope:'current_search',contextId,revision,expires:+current.expiresAt}
      const result=decide(proposal,request.text,{
        actor:ownerId,activeTurn:id,now,today,turn:{...binding,id,cancelled:false},
        context:{...c,...binding,destination:'Đà Lạt'},
        display:{...binding,expires:latest?Math.min(binding.expires,+latest.createdAt+300000):0,
          rooms:bound.map((room,i)=>({...room,alias:'r'+(i+1)}))},allowed:new Set(members)},diagnostic=>{
          // Fixed codes and booleans only. Never emit the original proposal or source.
          if(dispatch?.actionLog)console.info(JSON.stringify({event:'MONEY_VALIDATION',...diagnostic}))
        },resolution=>{
          if(dispatch?.actionLog)console.info(JSON.stringify({event:'ACTION_RESOLUTION',...resolution}))
        })
      dispatch?.actionLog?.(result.status,result.reason??'OK',result.ignored??[])
      const selection=fixtureSelection('')
      if(result.status==='DENIED')throw Error('INVALID_ACTION')
      if(result.status==='ANSWER'&&result.tool==='search_rooms'&&!parent){
        decision={policy:{status:'ANSWER',summary:'',tool:'search_rooms'},selection:{...selection,compare:!!result.pair},pair:result.pair}
      }else if(result.status!=='REFUSED'){
        const d=result.draft
        const summary=result.question??'Bạn kiểm tra lại tiêu chí trước khi tiếp tục nhé.'
        decision={policy:{status:'NEEDS_INPUT',summary},selection}
        if(d&&(result.reason==='CONFIRM'||result.unitReview)&&!parent){
          decision.slots={until:new Date(now+300000).toISOString(),guests:d.guests,amount:d.amountVnd,unit:d.unit,
            preferences:d.preference?[d.preference.toLowerCase()]:undefined,needsDates:false}
        }
      }
    }else{
    let diagnosis:Parameters<Diagnose>|undefined
    decision=authorize(proposal,request.text,c,parent,bound,today,independent,source,(...args)=>{diagnosis=args})
    if(diagnosis)dispatch?.diagnose?.(...diagnosis)
    else dispatch?.diagnose?.(decision.slots||decision.policy.change?'REVIEW':
      decision.policy.tool==='search_rooms'?'SEARCH_ALLOWED':decision.policy.status==='NEEDS_INPUT'?
      (proposal.intent==='COMPARE'?'REFERENCE':'CONSTRAINT'):'OTHER')
    }
    if(actionMode&&request.resultSetId)referencedSet=request.resultSetId
    if(decision.selected||decision.pair){
      referencedSet=setId
      if(actionMode)originTurn=latest?.id
    }
  }
  const {policy,selection,selected,pair}=decision
  return {policy,selection,selected,pair,referencedSet,originTurn,flow:decision.slots?{kind:'search',slots:decision.slots}:undefined}
}
