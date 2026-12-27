import type {Room} from './catalog'

const names={KING:'giường King',QUEEN:'giường Queen',DOUBLE:'giường Double',SINGLE:'giường đơn',SOFA:'sofa giường'}
/** "1 giường Double hoặc 2 giường đơn". Empty when the hotel has not said. */
export const bedText=(room:Pick<Room,'beds'>)=>{
  const beds=room.beds??[]
  return [...new Set(beds.map(b=>b.option??1))].map(n=>beds.filter(b=>(b.option??1)===n).map(b=>b.count+' '+names[b.type]).join(' và ')).join(' hoặc ')
}
/** The beds and the guest limit together, because one explains the other. */
export const roomFor=(room:Pick<Room,'beds'|'capacity'>)=>[bedText(room),'Tối đa '+room.capacity+' khách'].filter(Boolean).join(' · ')
/** Every kind of bed the rooms of one hotel offer. */
export const bedKinds=(rooms:Pick<Room,'beds'>[])=>Object.entries(names).filter(([type])=>rooms.some(r=>r.beds?.some(b=>b.type===type))).map(([,name])=>name)
