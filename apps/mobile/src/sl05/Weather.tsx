import React,{useEffect,useRef,useState} from 'react'
import {AppState,Linking,Modal,Pressable,ScrollView,Text,View} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons'
import {session} from '../sl01/native'
import {draft} from '../sl01/session'
import {StackHeader} from '../sl01/Headers'
import {Action,c,dates,s} from '../sl02/ui'
import {belongs,condition,identity,path,RequestGate,timeline,type Forecast,type Origin} from './model'

const keyOf=(o:Origin)=>identity(o,session.generation,session.port.uid(),o.mode)
const label=(o:Origin)=>o.locationId===draft.locationId?'Đà Lạt':'Điểm đến'
const time=(value:string,zone:string)=>new Intl.DateTimeFormat('vi-VN',{
  timeZone:zone,hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'
}).format(new Date(value))
type Props={origin:Origin,choose?:()=>void}
export function WeatherEntry({origin,choose}:Props){
  const [opened,set]=useState('')
  const key=keyOf(origin)
  const close=()=>set('')
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={'Xem thời tiết · '+label(origin)}
      onPress={()=>set(key)} style={({pressed})=>({backgroundColor:pressed?c.contextAndDisabledSurface:c.surfaceSubtle,
        minHeight:56,padding:14,borderRadius:16,flexDirection:'row',alignItems:'center',gap:10})}>
      <Icon name="calendar-month-outline" size={22} color={c.brand}/>
      <Text style={[s.label,{flex:1}]}>Thời tiết tại {label(origin)}</Text>
      <Icon name="chevron-right" size={22} color={c.textSecondary}/>
    </Pressable>
    {opened===key&&<Modal visible animationType="slide" onRequestClose={close}>
      <WeatherScreen origin={origin} back={close} choose={choose?()=>{close();choose()}:undefined}/>
    </Modal>}
  </>
}

export function WeatherScreen({origin:o,back,choose}:Props&{back:()=>void}){
  const key=keyOf(o)
  const gate=useRef(new RequestGate()).current
  const [epoch,reload]=useState(0)
  const [view,show]=useState<{key:string,forecast?:Forecast,offline?:boolean,error?:boolean,busy?:boolean}>()
  const data=view?.key===key?view:undefined
  const f=data?.forecast
  const busy=!data||!!data.busy
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')reload(i=>i+1)})
    return ()=>subscription.remove()
  },[])
  useEffect(()=>{
    const accept=gate.issue(key),controller=new AbortController()
    const cache='forecast:'+key
    const current=()=>accept(keyOf(o))
    show({key,busy:true})
    async function load(){
      if(!o.checkIn||!o.checkOut){show({key});return}
      try{
        const response=await session.port.send(path(o),'GET',undefined,{},controller.signal)
        if(!current())return
        if(!response.ok){show({key,error:true});return}
        const {data:result}=await response.json() as {data:Forecast}
        if(!current())return
        if(!result||result.source!==(o.mode??'FIXTURE')||!belongs(o,result)||result.status==='ERROR'){
          show({key,error:true});return
        }
        if(result.fetchedAt)session.privateCache.set(cache,result)
        show({key,forecast:result})
      }catch{
        if(current())show({key,offline:true,forecast:session.privateCache.get(cache) as Forecast|undefined})
      }
    }
    void load()
    return ()=>{gate.cancel();controller.abort()}
  },[key,epoch])
  const rows=f?timeline(f):[]
  const count=f?.days.length??0
  const older=f?.freshness==='STALE'||data?.offline
  const warning=[data?.offline?'Mất kết nối. Đang xem dữ liệu đã lưu.':f?.freshness==='STALE'?'Dữ liệu cũ. Chưa thể cập nhật dự báo.':'',
    f?.coverage==='PARTIAL'?'Một số ngày chưa có dự báo.':''].filter(Boolean).join(' ')
  return <SafeAreaView style={{flex:1,backgroundColor:c.canvas}}>
    <View style={{paddingHorizontal:16,paddingVertical:6}}><StackHeader title="Thời tiết" back={back}/></View>
    <ScrollView contentContainerStyle={{padding:16,gap:16,paddingBottom:36}}>
      <View style={{gap:6}}>
        <Text accessibilityRole="header" style={s.title}>{label(o)}</Text>
        {o.checkIn&&o.checkOut&&<Text style={s.note}>{dates(o.checkIn,o.checkOut)} · Giờ địa phương</Text>}
      </View>
      {busy?<Text accessibilityLiveRegion="polite" style={s.note}>Đang tải dự báo…</Text>:
        !o.checkIn||!o.checkOut?<><Text style={s.label}>Chọn đủ ngày để xem dự báo cho kỳ nghỉ.</Text>
          {choose&&<Action solid title="Chọn ngày" onPress={choose}/>}</>:
        !f?<><Text accessibilityLiveRegion="polite" style={s.name}>Chưa tải được dự báo</Text>
          <Text style={s.note}>{data.offline?'Kiểm tra kết nối mạng rồi thử lại.':'Vui lòng thử lại sau ít giây.'}</Text></>:
        <>
          <View style={{gap:8}}>
            <Text style={[s.label,{color:c.brand}]}>{f.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo'}</Text>
            <Text accessibilityLiveRegion="polite" style={s.name}>{count?'Có dự báo cho '+count+'/'+rows.length+' ngày':'Chưa có dự báo cho kỳ lưu trú này'}</Text>
          </View>
          {!!warning&&<Text style={[s.label,{padding:14,borderRadius:14,backgroundColor:c.warningTint,color:c.warning}]}>{warning}</Text>}
          {count>0?<View style={{backgroundColor:c.surfaceSubtle,borderRadius:18,paddingHorizontal:16}}>
            {rows.map(({day,date},i)=>{
              const description=condition(day?.weatherCode??null)
              const weekday=['CN','T2','T3','T4','T5','T6','T7'][new Date(date).getUTCDay()]
              return <View key={date} style={{gap:6,paddingVertical:16,borderTopWidth:i?1:0,borderColor:c.divider}}>
                <Text style={s.label}>{weekday}, {date.slice(8)}/{date.slice(5,7)}{!i?' · Nhận phòng':date===f.checkOut?' · Trả phòng':''}</Text>
                {day?<><View style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                  {['Mưa','Nhiều mây','Ít mây','Trời quang'].includes(description)&&<Icon name={description==='Mưa'?'weather-rainy':description==='Nhiều mây'?'weather-cloudy':description==='Ít mây'?'weather-partly-cloudy':'weather-sunny'} size={22} color={c.textSecondary}/>}
                  <Text style={[s.note,{flexGrow:1}]}>{description||'Chưa rõ trạng thái'}</Text>
                  <Text style={s.label}>{day.rainProbabilityPct===null?'Chưa có xác suất mưa':day.rainProbabilityPct+'%'}</Text>
                </View>
                {(day.temperatureMinC!==null||day.temperatureMaxC!==null)&&<Text style={s.note}>Thấp nhất {day.temperatureMinC??'—'} °C · Cao nhất {day.temperatureMaxC??'—'} °C</Text>}</>:<Text style={s.note}>Chưa có dự báo cho ngày này</Text>}
              </View>
            })}
          </View>:<Text style={s.note}>Các ngày đã chọn nằm ngoài khoảng dự báo hiện có.</Text>}
          {count>0&&<Text style={s.note}>Phần trăm là khả năng mưa cao nhất trong ngày, không phải lượng mưa hay thời gian mưa.</Text>}
          <View style={{gap:5}}>
            <Text style={s.note}>Nguồn · {f.source==='FIXTURE'?'TraVi mô phỏng':'Open-Meteo'}</Text>
            {f.fetchedAt&&<Text style={s.note}>Lấy lúc {time(f.fetchedAt,f.timezone)}</Text>}
            {f.source==='OPEN_METEO'&&<Action title="Open-Meteo · CC BY 4.0" onPress={()=>void Linking.openURL('https://open-meteo.com/')}/>}
          </View>
        </>}
      {!busy&&!!o.checkIn&&!!o.checkOut&&<Action title={!f?'Thử lại':'Tải lại'} icon="refresh" solid={!f} outline={!!f}
        disabled={busy} onPress={()=>reload(i=>i+1)}/>}
      {!!o.checkIn&&!!o.checkOut&&choose&&o.kind!=='booking'&&o.kind!=='public'&&
        <Action title={o.kind==='stay'?'Sửa ngày của kỳ lưu trú':'Đổi ngày'} icon="calendar-month-outline" onPress={choose}/>}
      {f&&!older&&<Text style={s.note}>Dự báo được lưu trong 60 phút.</Text>}
      <Text style={s.note}>Theo dõi thời tiết chưa khả dụng trong bản thử nghiệm này.</Text>
    </ScrollView>
  </SafeAreaView>
}
