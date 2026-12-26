import type {Criteria} from './criteria'

export type Intent={rooms?:{roomId:string,quantity:number}[],action:'save'|'quote',sourceRoute:'home',contextId?:string,revision?:number,
  selectedRoomIds:string[],scroll:number,fingerprint:string}
export function resume(intent:Intent,criteria:Criteria,ids:string[]){
  return intent?.sourceRoute==='home' && ['save','quote'].includes(intent.action)
    && intent.fingerprint===JSON.stringify(criteria)&&intent.selectedRoomIds.length<=3
    && new Set(intent.selectedRoomIds).size===intent.selectedRoomIds.length
    && intent.selectedRoomIds.every(id=>ids.includes(id))?intent:null
}
