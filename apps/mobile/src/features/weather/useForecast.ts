import {useEffect,useRef,useState} from 'react'
import {AppState} from 'react-native'
import {session} from '../../core/session/native'
import {type Forecast,type Origin,path,RequestGate} from '../../domain/weather'
import {cached,keyOf,matches,valid} from './forecast'

type View={key:string,forecast?:Forecast,offline?:boolean,busy?:boolean}
/** The forecast for one origin. A reply that no longer matches the open screen is dropped. */
export function useForecast(o:Origin){
  const key=keyOf(o)
  const gate=useRef(new RequestGate()).current
  const [epoch,reload]=useState(0)
  const [view,show]=useState<View>()
  const data=view?.key===key?view:undefined
  const f=data?.forecast
  const busy=!data||!!data.busy
  useEffect(()=>{
    if(f?.source!=='OPEN_METEO'||!f.fetchedAt||f.freshness!=='FRESH')return
    const timer=setTimeout(()=>{
      if(keyOf(o)!==key)return
      show(previous=>previous?.forecast===f?{...previous,forecast:{...f,status:'STALE',freshness:'STALE'}}:previous)
    },Math.max(0,Date.parse(f.fetchedAt)+3600000-Date.now()))
    return ()=>clearTimeout(timer)
  },[key,f])
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')reload(i=>i+1)})
    return ()=>subscription.remove()
  },[])
  useEffect(()=>{
    const accept=gate.issue(key),controller=new AbortController()
    const cache='forecast:'+key
    const current=()=>accept(keyOf(o))
    function fail(){
      session.privateCache.delete(cache)
      show({key})
    }
    function recover(offline=false){
      const saved=cached(o,key)
      const forecast:Forecast|undefined=saved?{...saved,status:'STALE',freshness:'STALE'}:undefined
      if(forecast)session.privateCache.set(cache,forecast)
      show({key,offline,forecast})
    }
    show({key,busy:true})
    async function load(){
      if(!o.checkIn||!o.checkOut){show({key});return}
      let response:Response
      try{
        response=await session.port.send(path(o),'GET',undefined,{},controller.signal)
      }catch{
        if(current())recover(true)
        return
      }
      if(!current())return
      if(!response.ok){
        if(response.status===429||response.status===503)recover()
        else fail()
        return
      }
      try{
        const {data:result}=await response.json() as {data:Forecast}
        if(!current())return
        if(!matches(o,result))return fail()
        if(result.status==='ERROR'&&result.freshness==='UNAVAILABLE'&&result.coverage==='NONE'&&
          result.timezone==='Asia/Ho_Chi_Minh'&&result.fetchedAt===null&&result.sourceTime===null&&
          Array.isArray(result.days)&&!result.days.length&&Array.isArray(result.missingDates)&&
          result.missingDates.length===(Date.parse(o.checkOut)-Date.parse(o.checkIn))/86400000+1&&
          result.missingDates.every((date,i)=>Date.parse(date)===Date.parse(o.checkIn!)+i*86400000))return recover()
        if(!valid(o,result))return fail()
        session.privateCache.set(cache,result)
        show({key,forecast:result})
      }catch{
        if(current())fail()
      }
    }
    void load()
    return ()=>{gate.cancel();controller.abort()}
  },[key,epoch])
  return {forecast:f,offline:data?.offline,busy,reload:()=>reload(i=>i+1)}
}
