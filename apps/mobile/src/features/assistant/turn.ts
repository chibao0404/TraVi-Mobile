import type {Context} from '../../core/session/session'
import type {Booking} from '../../domain/booking'
import type {Result} from '../../domain/catalog'
import type {Stay} from '../../domain/stay'

export type Input={lookupOnly?:boolean,parentTurnId?:string,turnId:string,text:string,contextId:string,contextRevision:number,inputSource:'TEXT',analysisId:null,resultSetId:string|null}
export type SlotSet={until:string,guests?:number,arrival?:string,departure?:string,needsDates?:boolean,
 amount?:number,unit?:'NIGHT'|'TOTAL',preferences?:string[]}
type DisplayV1={slots?:SlotSet,criteria:Context['criteria'],resume:boolean,guests?:number,ackRevision?:number,confirmedAt?:string,
 result?:Pick<Result,'items'|'combos'|'resultSetId'|'expiresAt'>}
export type Turn={/** What this answer was searched with. */criteria?:Context['criteria'],displayV1?:DisplayV1,createdAt:string,id:string,userText:string,contextId:string,contextRevision:number,stage:string,state:string,response:any}
export type Choice={label:string,detail:string,stay?:Stay,booking?:Booking}
export const asksAgain=(row:Turn)=>!!row.response?.actions?.some((a:{type:string,resourceId:string|null})=>a.type==='ASK_ASSISTANT'&&a.resourceId===row.id)
export const againTitle=(row:Turn)=>row.response?.actions?.some((a:{label:string})=>a.label==='Tìm phòng')?'Xác nhận và tìm phòng':'Xác nhận và tạo lịch trình'
export const stages:Record<string,string>={RECEIVED:'Đã nhận yêu cầu',PLANNING:'Đang kiểm tra nhu cầu',RETRIEVING:'Đang tra cứu',COMPOSING:'Đang tổng hợp',VALIDATING:'Đang đối chiếu dữ liệu'}
export const id=()=> 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,k=>(k==='x'?Math.floor(Math.random()*16):8+Math.floor(Math.random()*4)).toString(16))
