import {fixtureSelection} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import {plan} from '../intent/policy.js'
import {searchSlots} from '../intent/search-intent.js'
import {acceptSemantic,semanticInput,semanticSchema} from '../intent/semantic.js'
import {valid} from '../model/json-schema.js'
import type {FixtureModel} from '../model/model-gateway.js'
import type {FollowUp} from './follow-up.js'
import type {Turn} from './turn-state.js'

export type Plan={policy:ReturnType<typeof plan>,selection:ReturnType<typeof fixtureSelection>,flow:ReturnType<typeof searchSlots>,
  selected?:string,pair?:string[],referencedSet?:string,originTurn?:string}
/** Planning by the written rules. A reading of the search details counts only when the model port reads the same. */
export async function rulePlan(model:FixtureModel,turn:Turn,{linked,prior,parent}:FollowUp):Promise<Plan>{
  const {id,ownerId,revision,request:{text},criteria:c,independent,phase}=turn
  const policy=plan(text,c),selection=fixtureSelection(normalize(text))
  let flow=independent?searchSlots(text,c,policy,parent,!!(linked&&(prior.resultSetId||prior.displayV1?.result))):undefined
  if(flow?.kind==='search'){
    const output=await model.call('planner',id,ownerId,revision,semanticInput(text,c,parent),()=>phase('PLANNING'))
    if(!valid(semanticSchema,output))throw Error('INVALID_SEMANTIC_SCHEMA')
    if(!acceptSemantic(output,flow.slots))flow={kind:'uncertain',summary:'Bạn xác nhận lại nhu cầu tìm phòng nhé.'}
  }
  return {policy,selection,flow}
}
