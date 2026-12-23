import React,{useEffect,useRef,useState} from 'react'
import {AppState,Linking,Modal,Pressable,ScrollView,Text,View,StyleSheet,useWindowDimensions} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {session} from '../sl01/native'
import {draft} from '../sl01/session'
import {StackHeader} from '../sl01/Headers'
import {Action,c,dates,s} from '../sl02/ui'
import {belongs,condition,identity,path,RequestGate,timeline,type Forecast,type Origin} from './model'

const weather={slate:'#536C73',mist:'#EEF3F2'}
const w=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:8},
  spread:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
  card:{borderRadius:16,borderWidth:1,borderColor:c.divider,padding:14,gap:8,backgroundColor:c.surfaceSubtle},
  tile:{backgroundColor:weather.mist,borderRadius:12,width:40,height:40,alignItems:'center',justifyContent:'center'},
  small:{color:c.textSecondary,fontSize:14},
  rain:{fontSize:23,fontWeight:'700',color:weather.slate},
  line:{borderColor:c.divider,paddingVertical:12,gap:6},
  bar:{flex:1,height:5,borderRadius:3}
})
// Metro inlines the public profile at bundle time. Routes never supply it.
const expected=(o:Origin)=>o.mode??(__DEV__&&process.env.EXPO_PUBLIC_WEATHER_SOURCE==='OPEN_METEO'?'OPEN_METEO':'FIXTURE')
const keyOf=(o:Origin)=>identity(o,session.generation,session.port.uid(),expected(o))
const label=(o:Origin)=>o.locationId===draft.locationId?'Đà Lạt':'Điểm đến'
const time=(value:string,zone:string)=>new Intl.DateTimeFormat('vi-VN',{
  timeZone:zone,hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'
}).format(new Date(value))
type Props={origin:Origin,choose?:()=>void,context?:string}
const source=(f:Forecast)=>f.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo'
const short=(date:string)=>date.slice(8)+'/'+date.slice(5,7)
function period(o:Origin,compact=false){
  const a=o.checkIn,b=o.checkOut
  if(!a||!b)return 'Chưa chọn ngày'
  if(a.slice(0,4)!==b.slice(0,4))return dates(a,b)
  return (a.slice(0,7)===b.slice(0,7)?a.slice(8):short(a))+' – '+short(b)+(compact?'':'/'+b.slice(0,4))
}
const matches=(o:Origin,f:Forecast)=>!!f&&belongs(o,f)&&f.source===expected(o)
function valid(o:Origin,f:Forecast){
  if(!matches(o,f)||!o.checkIn||!o.checkOut||!f.fetchedAt||!Number.isFinite(Date.parse(f.fetchedAt))||
    f.timezone!=='Asia/Ho_Chi_Minh'||!Array.isArray(f.days)||!Array.isArray(f.missingDates))return false
  const rows=timeline(f)
  const start=Date.parse(o.checkIn)
  return rows.length===(Date.parse(o.checkOut)-start)/86400000+1&&
    rows.every(({date},i)=>Date.parse(date)===start+i*86400000)&&
    f.days.every(d=>[d.weatherCode,d.temperatureMinC,d.temperatureMaxC,d.rainProbabilityPct].every(v=>v===null||Number.isFinite(v))&&
      (d.rainProbabilityPct===null||d.rainProbabilityPct>=0&&d.rainProbabilityPct<=100))&&
    f.coverage===(!f.days.length?'NONE':f.missingDates.length?'PARTIAL':'FULL')&&
    (f.freshness==='STALE'?f.status==='STALE':f.freshness==='FRESH'&&
      f.status===(!f.days.length?'OUT_OF_RANGE':f.missingDates.length?'PARTIAL':'COVERED'))
}
function cached(o:Origin,key:string){
  const f=session.privateCache.get('forecast:'+key) as Forecast|undefined
  if(!f||!valid(o,f))return undefined
  if(f.source==='OPEN_METEO'&&f.fetchedAt&&Date.now()-Date.parse(f.fetchedAt)>=3600000)
    return {...f,status:'STALE' as const,freshness:'STALE' as const}
  return f
}
function coverage(f:Forecast){
  return f.days.length?'Có dự báo '+f.days.length+'/'+(f.days.length+f.missingDates.length)+' ngày':'Chưa có dự báo cho kỳ này'
}

export function WeatherEntry({origin,choose,context}:Props){
  const [opened,set]=useState('')
  const key=keyOf(origin)
  const close=()=>set('')
  const f=cached(origin,key)
  const detail=period(origin,true)+(f?' · '+source(f):'')
  const status=f?(f.freshness==='STALE'?'Dự báo cũ · ':'')+coverage(f):'Xem dự báo'
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={['Xem thời tiết',label(origin),detail,status].join(' · ')}
      onPress={()=>set(key)} style={({pressed})=>[w.card,w.row,{minHeight:56,opacity:pressed?.72:1}]}>
      <View style={w.tile}><Icon name="weather-partly-cloudy" size={26} color={weather.slate}/></View>
      <View style={{flex:1,gap:4}}>
        <Text style={s.label}>Thời tiết kỳ nghỉ</Text>
        <Text style={w.small}>{detail}</Text>
        <Text style={[s.label,{fontSize:14,color:f&&(f.freshness==='STALE'||f.coverage!=='FULL')?c.warning:weather.slate}]}>{status}</Text>
      </View>
      <Icon name="chevron-right" size={22} color={c.textSecondary}/>
    </Pressable>
    {opened===key&&<Modal visible animationType="slide" onRequestClose={close}>
      <WeatherScreen origin={origin} context={context} back={close} choose={choose?()=>{close();choose()}:undefined}/>
    </Modal>}
  </>
}

const symbols:Record<string,React.ComponentProps<typeof Icon>['name']>={
  'Mưa':'weather-rainy','Mưa phùn':'weather-rainy','Nhiều mây':'weather-cloudy','Ít mây':'weather-partly-cloudy',
  'Trời quang':'weather-sunny','Sương mù':'weather-fog','Tuyết':'weather-snowy','Dông':'weather-lightning'
}
function Days({f}:{f:Forecast}){
  const {fontScale,width}=useWindowDimensions()
  const stack=width/fontScale<300
  return <>
    <View style={w.spread}><Text style={s.name}>Dự báo từng ngày</Text><Text style={w.small}>Khả năng mưa cao nhất trong ngày</Text></View>
    <View style={[w.card,{paddingVertical:0,gap:0,backgroundColor:c.canvas}]}>
      {timeline(f).map(({day,date},i)=>{
        const description=condition(day?.weatherCode??null)
        const weekday=['CN','T2','T3','T4','T5','T6','T7'][new Date(date).getUTCDay()]
        const low=day?.temperatureMinC,high=day?.temperatureMaxC
        const temperature=low!=null&&high!=null?low+'–'+high+' °C':low!=null?'Thấp nhất '+low+' °C':high!=null?'Cao nhất '+high+' °C':''
        return <View key={date} accessible style={[w.line,{borderTopWidth:i?1:0}]}>
          <View style={w.spread}>
            <Text style={s.label}>{weekday}, {short(date)}</Text>
            {(!i||date===f.checkOut)&&<Text style={w.small}>{!i?'Nhận phòng':'Trả phòng'}</Text>}
          </View>
          <View style={stack?{gap:4}:w.row}>
            <View style={[w.row,!stack&&{flex:1}]}>
              <View style={[w.tile,!day&&{backgroundColor:c.surfaceSubtle}]}>
                <Icon name={symbols[description]??'minus-circle-outline'} size={26} color={day?weather.slate:c.textSecondary}/>
              </View>
              <View style={{flex:1}}>
                <Text style={s.label}>{day?description||'Chưa rõ trạng thái':'Chưa có dự báo cho ngày này'}</Text>
                {!!temperature&&<Text style={w.small}>{temperature}</Text>}
              </View>
            </View>
            <View style={stack?w.spread:{alignItems:'flex-end',maxWidth:'43%'}}>
              <Text style={w.rain}>{day?.rainProbabilityPct==null?'—':day.rainProbabilityPct+'%'}</Text>
              {!!day&&<Text style={w.small}>{day.rainProbabilityPct===null?'Chưa có xác suất mưa':'Khả năng mưa'}</Text>}
            </View>
          </View>
        </View>
      })}
    </View>
  </>
}

function Summary({f,offline}:{f:Forecast,offline?:boolean}){
  const rows=timeline(f)
  const stale=f.freshness==='STALE'
  const warning=offline||stale||f.coverage!=='FULL'
  const missing=f.missingDates
  const note=[
    offline?'Mất kết nối. Đang xem dữ liệu đã lưu.':stale?'Dữ liệu cũ. Chưa thể cập nhật dự báo.':'',
    !f.days.length?'Chưa có dữ liệu cho các ngày đã chọn.':missing.length?
      'Một số ngày chưa có dự báo: '+missing.slice(0,3).map(short).join(', ')+(missing.length>3?'…':'.'):
      'Đủ ngày nhận và trả phòng.'
  ].filter(Boolean).join(' ')
  return <View accessibilityLiveRegion="polite" style={[w.card,warning&&{backgroundColor:c.warningTint}]}>
    <View style={w.row}>
      <Icon name={offline?'cloud-off-outline':stale?'clock-outline':warning?'alert-outline':'calendar-month-outline'} size={23} color={warning?c.warning:weather.slate}/>
      <Text style={[s.label,{flex:1},warning&&{color:c.warning}]}>{stale||offline?'Dự báo cũ · ':''}{coverage(f)}</Text>
    </View>
    {!!f.days.length&&<View style={{flexDirection:'row',gap:rows.length<=14?5:0}}>
      {rows.map(({date,day})=><View key={date} style={[w.bar,{backgroundColor:day?weather.slate:c.divider}]}/>)}
    </View>}
    <Text style={w.small}>{note}</Text>
  </View>
}

export function WeatherScreen({origin:o,back,choose,context}:Props&{back:()=>void}){
  const key=keyOf(o)
  const gate=useRef(new RequestGate()).current
  const [epoch,reload]=useState(0)
  const [view,show]=useState<{key:string,forecast?:Forecast,offline?:boolean,busy?:boolean}>()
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
  const dated=!!o.checkIn&&!!o.checkOut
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
  const originLabel=context??(o.kind==='stay'?'Theo kỳ đã lưu':o.kind==='booking'?'Theo đặt phòng #'+o.id.slice(0,8).toUpperCase():
    o.kind==='public'?'Theo liên kết':'Theo ngày đang tìm')
  return <SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
    <View style={{paddingHorizontal:16,paddingVertical:6}}><StackHeader title="Thời tiết" back={back}/></View>
    <ScrollView contentContainerStyle={{paddingHorizontal:16,paddingTop:8,gap:14,paddingBottom:36}}>
      <View style={{gap:6}}>
        <Text accessibilityRole="header" style={s.title}>{label(o)}</Text>
        {dated&&<View style={w.row}><Icon name="calendar-blank-outline" size={17} color={c.textSecondary}/>
          <Text style={[w.small,{flex:1}]}>{period(o)} · Giờ địa phương</Text></View>}
        <View style={w.row}><Icon name="map-marker-outline" size={17} color={c.textSecondary}/>
          <Text style={[w.small,{flex:1}]}>{originLabel}</Text></View>
      </View>
      {busy?<Text accessibilityLiveRegion="polite" style={s.note}>Đang tải dự báo…</Text>:
        !dated?<View style={w.card}><Text style={s.label}>Chọn đủ ngày để xem dự báo cho kỳ nghỉ.</Text>
          {choose&&o.kind!=='booking'&&<Action solid title={o.kind==='public'?'Về tìm phòng để chọn ngày':'Chọn ngày'} onPress={choose}/>}</View>:
        !f?<View style={w.card}><Text accessibilityLiveRegion="polite" style={s.name}>Chưa tải được dự báo</Text>
          <Text style={s.note}>{data?.offline?'Kiểm tra kết nối mạng rồi thử lại.':'Vui lòng thử lại sau ít giây.'}</Text>
          <Action title="Thử lại" icon="refresh" solid onPress={()=>reload(i=>i+1)}/></View>:
        <>
          <Summary f={f} offline={data?.offline}/>
          {f.days.length>0&&<Days f={f}/>}
          <View style={w.spread}>
            <View style={{gap:3,flexGrow:1,flexBasis:180}}>
              <Text style={w.small}>Nguồn dự báo</Text>
              <Text style={s.label}>{source(f)}</Text>
              {f.fetchedAt&&<Text style={w.small}>Lấy lúc {time(f.fetchedAt,f.timezone)}</Text>}
              {f.sourceTime&&<Text style={w.small}>Giờ từ nguồn {time(f.sourceTime,f.timezone)}</Text>}
              {f.source==='OPEN_METEO'&&<Action title="Open-Meteo · CC BY 4.0" onPress={()=>void Linking.openURL('https://open-meteo.com/')}/>}
            </View>
            <Pressable accessibilityRole="button" onPress={()=>reload(i=>i+1)}
              style={({pressed})=>[w.row,{minHeight:48,minWidth:48,paddingHorizontal:6,opacity:pressed?.65:1,flexWrap:'wrap'}]}>
              <Icon name="refresh" size={20} color={c.brand}/><Text style={[s.label,{color:c.brand}]}>Tải lại</Text>
            </Pressable>
          </View>
        </>}
      {dated&&choose&&o.kind!=='booking'&&o.kind!=='public'&&
        <Action title={o.kind==='stay'?'Sửa ngày của kỳ lưu trú':'Đổi ngày'} icon="calendar-month-outline" onPress={choose}/>}
      <View style={[w.row,{borderTopWidth:1,borderColor:c.divider,paddingTop:12}]}>
        <Icon name="bell-outline" size={18} color={c.textSecondary}/>
        <Text style={[w.small,{flex:1}]}>Theo dõi thời tiết chưa khả dụng trong bản thử nghiệm này.</Text>
      </View>
    </ScrollView>
  </SafeAreaView>
}
