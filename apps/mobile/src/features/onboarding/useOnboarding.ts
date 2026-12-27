import {useEffect,useRef,useState} from 'react'
import {session} from '../../core/session/native'
import {feeds} from '../../data/feeds.api'
import type {City} from '../../data/locations.api'
import {cityList,store} from '../../data/store'
import {maxCities,phoneOf,type Profile,profileSchema} from '../../domain/profile'

type Draft=Omit<Profile,'version'|'displayName'|'phone'>&{name:string,phone:string}
export const steps=3
/** Three short pages of questions. Nothing is stored before the last one is sent. */
export function useOnboarding(done:()=>void){
  const [step,go]=useState(0),[profile,setProfile]=useState<Profile>(),[cities,setCities]=useState<City[]>([])
  const [draft,setDraft]=useState<Draft>({name:'',phone:'',cityIds:[],attributes:[]})
  const [error,fail]=useState(''),[busy,wait]=useState(true),[attempt,retry]=useState(0)
  const live=useRef(true)
  async function load(){
    wait(true);fail('')
    try{
      const [raw,items]=await Promise.all([session.request<unknown>('profile'),cityList()])
      const known=profileSchema.parse(raw)
      if(!live.current)return
      setCities(items);setProfile(known)
      const {version:_,displayName,phone,...rest}=known
      setDraft({...rest,name:displayName??'',phone:phone??''})
    }catch{if(live.current)fail('load')}
    finally{if(live.current)wait(false)}
  }
  useEffect(()=>{live.current=true;void load();return ()=>{live.current=false}},[attempt])
  const edit=(change:Partial<Draft>)=>{fail('');setDraft(d=>({...d,...change}))}
  const toggle=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
  function city(id:string){
    if(draft.cityIds.length===maxCities&&!draft.cityIds.includes(id)){fail('cities');return}
    edit({cityIds:toggle(draft.cityIds,id)})
  }
  async function next(){
    if(!step){
      if(!draft.name.trim())return fail('name')
      if(phoneOf(draft.phone)===undefined)return fail('phone')
    }
    fail('')
    if(step<steps-1)return go(step+1)
    wait(true)
    const {name,phone,...rest}=draft
    try{
      await session.request('profile','PUT',{...rest,displayName:name.trim().replace(/\s+/g,' '),phone:phoneOf(phone)??null,expectedVersion:profile!.version})
      store.dispatch(feeds.util.invalidateTags(['Home']))
      if(live.current)done()
    }catch(e){
      if(!live.current)return
      // Another device answered first. Show its answers instead of writing over them.
      if(e instanceof Error&&e.message==='VERSION_STALE'){go(0);await load();if(live.current)fail('stale')}
      else fail('save')
    }finally{if(live.current)wait(false)}
  }
  return {busy,cities,city,draft,edit,error,next,profile,retry:()=>retry(attempt+1),step,
    attribute:(key:string)=>edit({attributes:toggle(draft.attributes,key)}),
    back:()=>{if(!step)return false;fail('');go(step-1);return true}}
}
