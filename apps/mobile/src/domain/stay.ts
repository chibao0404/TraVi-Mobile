import type {Criteria} from './criteria'

export type Stay={watchId:string|null,id:string,label:string,criteria:Criteria,revision:number,candidatesNeedRefresh:boolean,
  candidateRoomIds:string[],linkedBookingId:string|null,updatedAt:string}
