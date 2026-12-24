import {createRequire} from 'node:module'
import {plan} from './assistant-policy.js'
import {searchSlots,safeText,type SearchSlots} from './search-intent.js'

export const semanticSchema=createRequire(import.meta.url)('../../../packages/contracts/spec/ai/lodging_v2.schema.json')
export type SemanticInput={
 version:'lodging-v2'
 text:string
 current:{arrival:string|null,departure:string|null,guests:number|null,budget:number|null}
 prior:Omit<SearchSlots,'until'>|null
}
export function semanticInput(text:string,c:any,prior?:SearchSlots):SemanticInput{
 if(!safeText(text))throw Error('UNSAFE_INPUT')
 const {until:_,...known}=prior??{until:''}
 return {version:'lodging-v2',text,current:{arrival:c.checkIn,departure:c.checkOut,guests:c.guests,budget:c.budgetTotalVnd},prior:prior?known:null}
}
// Fixed output fields only. Never transport an identifier or accept display prose here.
export function proposal(s:SearchSlots){
 return {version:'lodging-v2',intent:'SEARCH',read:'SEARCH_AFTER_CONFIRMATION',
   guests:s.guests??null,amount:s.amount??null,unit:s.unit??null,arrival:s.arrival??null,
   departure:s.departure??null,preferences:s.preferences??[],
   missing:[...(s.needsDates?['DATES']:[]),...(s.amount&&!s.unit?['UNIT']:[])],uncertain:false}
}
export function fixtureSemantic(data:SemanticInput){
 const c={checkIn:data.current.arrival,checkOut:data.current.departure,guests:data.current.guests,budgetTotalVnd:data.current.budget}
 const previous=data.prior?{...data.prior,until:new Date(Date.now()+1000).toISOString()}:undefined
 const flow=searchSlots(data.text,c,plan(data.text,c),previous,true)
 if(flow?.kind!=='search')throw Error('NO_SAFE_INTERPRETATION')
 return proposal(flow.slots)
}
export function acceptSemantic(output:any,checked:SearchSlots){
 if(output.uncertain||output.intent!=='SEARCH')return false
 const local=proposal(checked)
 if(output.read!==local.read||output.guests!==local.guests||output.amount!==local.amount||
    output.unit!==local.unit||output.arrival!==local.arrival||output.departure!==local.departure)throw Error('UNSUPPORTED_SLOT')
 for(const key of ['preferences','missing'] as const){
   const observed:string[]=output[key]
   if(new Set(observed).size!==observed.length||observed.length!==local[key].length||
     observed.some(v=>!local[key].includes(v)))throw Error('UNSUPPORTED_FIELD')
 }
 return true
}
