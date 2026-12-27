import {normalize} from '../intent/language.js'
import {takesBack} from './facilities.js'

// The catalog has no field for the view, but hotels write it in the name of the room. Only that name counts.
const words='(?:view|huong|nhin)(?: ra)?(?: phia)?(?: mat)? bien|(?:sea|ocean) ?view'
/** The guest wants a room that looks at the sea. "Không cần view biển" does not. */
export const wantsSea=(text:string)=>new RegExp('\\b(?:'+words+')\\b').test(normalize(text))&&!/\bkhong (?:co )?(?:view|huong)/.test(normalize(text))&&!dropsSea(text)
export const dropsSea=(text:string)=>takesBack(text,words)
const written=/\b(?:sea|oceanl?|bay) ?view\b|\b(?:sea|ocean) ?front\b|\b(?:view|huong) bien\b/
/** What the name of a room says: the sea, a part of it, or nothing. "Deluxe Ocean" is a name and no view. */
export function seaIn(name:string):'full'|'partial'|null{
  const q=normalize(name)
  return !written.test(q)?null:/\bpartial\b|\bmot phan\b/.test(q)?'partial':'full'
}
type Room={room:{name:string},combo?:{rooms:{room:{name:string}}[]}}
/** Several rooms in one order count only when each of them has it. */
export function seaOf(card:Room){
  const all=(card.combo?.rooms.map(r=>r.room.name)??[card.room.name]).map(seaIn)
  return all.includes(null)?null:all.includes('partial')?'partial' as const:'full' as const
}
export const seaReason={full:'Tên phòng ghi hướng biển',partial:'Tên phòng ghi hướng biển một phần'}
export const seaMiss='Tên phòng không ghi hướng biển'
