import type {Tab} from './TabBar'
import type {Page} from './useShell'

type Position={generation:number,linked?:{booking:string,stay:string},from?:Tab,trips?:boolean,booked?:boolean,notice?:{page:Tab,target:string,booked?:boolean},offsets?:Partial<Record<Page,{key:string,y:number}>>}
// `notice` is the tab where a pressed notice was read, and what it opened.
// Only route position lives here. Private destinations expire with the session.
export const memory:{position:Position}={position:{generation:-1}}
