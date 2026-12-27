import {useEffect,useRef,useState} from 'react'
import {Linking} from 'react-native'
import {origin} from '../../core/server'
import {session} from '../../core/session/native'
import {maxStops,moved,type Order,orderOf,type SavedTrip,toDay,type TripChoice,type TripPlace} from '../../domain/trip'

type Draft={title:string,order:Order}
/** One saved itinerary. Changes stay on the phone until they are saved; the server then works out times and costs. */
export function useTrip(id:string,left:()=>void){
  const [trip,setTrip]=useState<SavedTrip>(),[draft,setDraft]=useState<Draft>(),[day,openDay]=useState(0)
  const [choices,setChoices]=useState<TripChoice[]>(),[picking,pick]=useState(false),[removing,confirm]=useState(false)
  const [busy,wait]=useState(false),[note,say]=useState('')
  const live=useRef(true),known=useRef(new Map<string,TripPlace>())
  const remember=(list:TripPlace[])=>{for(const p of list)known.current.set(p.id,p)}
  function show(next:SavedTrip){remember(next.plan.days.flatMap(d=>d.items).flatMap(i=>i.place??[]));setTrip(next)}
  async function run(work:()=>Promise<void>){
    if(busy)return
    wait(true);say('')
    try{await work()}
    catch(e){
      if(!live.current)return
      const code=(e as Error)?.message
      // Changed on another device: keep nothing half-done and show the newer one.
      if(code==='VERSION_STALE'){setDraft(undefined);setChoices(undefined);show(await session.request<SavedTrip>('trips/'+id).catch(()=>trip!));say('trip.stale')}
      else say(code==='NOT_FOUND'?'trip.gone':code==='OUT_OF_SCOPE'?'trip.tooLong':code==='INVALID_INPUT'?'trip.invalid':'trip.offline')
    }finally{if(live.current)wait(false)}
  }
  const load=()=>run(async()=>{const next=await session.request<SavedTrip>('trips/'+id);if(live.current)show(next)})
  useEffect(()=>{live.current=true;void load();return ()=>{live.current=false}},[id])
  const change=(order:Order)=>{say('');setDraft(d=>d&&{...d,order})}
  return {trip,draft,day,openDay,choices,picking,removing,confirm,busy,note,load,
    place:(key:string)=>known.current.get(key),
    edit:()=>{say('');if(trip)setDraft({title:trip.title,order:orderOf(trip.plan)})},
    cancel:()=>{say('');pick(false);setDraft(undefined)},
    rename:(title:string)=>setDraft(d=>d&&{...d,title}),
    move:(index:number,step:-1|1)=>draft&&change(moved(draft.order,day,index,step)),
    send:(index:number,target:number)=>{
      if(!draft)return
      const next=toDay(draft.order,day,index,target)
      if(next===draft.order)say('trip.dayFull');else change(next)
    },
    drop:(index:number)=>draft&&change(draft.order.map((d,n)=>n===day?d.filter((_,i)=>i!==index):d)),
    pick:(open:boolean)=>{
      say('');pick(open)
      if(open&&!choices)void run(async()=>{const {items}=await session.request<{items:TripChoice[]}>('trips/'+id+'/places');if(live.current){remember(items.map(x=>x.place));setChoices(items)}})
    },
    add:({kind,place}:TripChoice)=>{
      if(!draft)return
      if(draft.order[day].length>=maxStops||draft.order[day].includes(place.id))return say('trip.dayFull')
      if(kind==='ATTRACTION'&&draft.order.flat().includes(place.id))return say('trip.already')
      change(draft.order.map((d,n)=>n===day?[...d,place.id]:d));pick(false)
    },
    save:()=>run(async()=>{
      if(!trip||!draft)return
      const title=draft.title.trim().replace(/\s+/g,' ')
      if(!title)return say('trip.needName')
      const next=await session.request<SavedTrip>('trips/'+id,'PUT',{expectedVersion:trip.version,title,days:draft.order})
      session.privateCache.delete('trips.list')
      if(live.current){show(next);setDraft(undefined);setChoices(undefined);say('trip.updated')}
    }),
    remove:()=>run(async()=>{
      await session.request('trips/'+id,'DELETE')
      session.privateCache.delete('trips.list')
      for(const [key,value] of session.privateCache)if(key.startsWith('trip.saved.')&&value===id)session.privateCache.delete(key)
      if(live.current)left()
    }),
    /** The whole trip as a calendar file. The address works for ten minutes. */
    calendar:()=>run(async()=>{const {path}=await session.request<{path:string}>('trips/'+id+'/calendar','POST');await Linking.openURL(origin+path);if(live.current)say('trip.calendarOpened')})}
}
export type TripModel=ReturnType<typeof useTrip>
