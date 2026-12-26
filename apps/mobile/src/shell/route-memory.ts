import type {Tab} from './TabBar'
import type {Page} from './useShell'

type Position={generation:number,linked?:{booking:string,stay:string},from?:Tab,trips?:boolean,booked?:boolean,offsets?:Partial<Record<Page,{key:string,y:number}>>}
// Only route position lives here. Private destinations expire with the session.
export const memory:{position:Position}={position:{generation:-1}}
