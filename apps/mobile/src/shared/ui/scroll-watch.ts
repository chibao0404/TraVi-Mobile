/** Where the page of the current tab is scrolled to. Long lists read it without drawing the whole page again. */
export type Spot={y:number,view:number,content:number}
let spot:Spot={y:0,view:0,content:0}
const listeners=new Set<(spot:Spot)=>void>()
export const scrollSpot=()=>spot
export function moved(change:Partial<Spot>){
  spot={...spot,...change}
  for(const tell of listeners)tell(spot)
}
export function watchScroll(tell:(spot:Spot)=>void){
  listeners.add(tell)
  return ()=>{listeners.delete(tell)}
}
