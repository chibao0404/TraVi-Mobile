import {Pressable,ScrollView,Text,useWindowDimensions,View} from 'react-native'
import {useEffect,useState} from 'react'
import {vnd} from '../../core/i18n/vi'
import {session} from '../../core/session/native'
import {type CalendarDay,calendarSchema,nextDay,range,shortVnd} from '../../domain/catalog'
import {validateDraft} from '../../domain/criteria'
import {Action} from '../ui/Action'
import {dates} from '../ui/labels'
import {s} from '../ui/styles'
import {c} from '../ui/tokens'
import {type Form,inside,type Offer} from './search-form'

export function Calendar({form,set,offer}:{form:Form,set:(v:Form)=>void,offer?:Offer}){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  const [month,move]=useState((offer&&!(form.checkIn&&inside(form,offer))?offer.from:!validateDraft(form).errors.checkIn&&form.checkIn||today).slice(0,7)+'-01')
  const {width,fontScale}=useWindowDimensions()
  const first=new Date(month),offset=(first.getUTCDay()+6)%7
  const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
  // Seven columns fit the sheet. Height keeps an easy touch size when a narrow phone needs slimmer cells.
  const size=Math.max(Math.floor((width-32)/7),Math.ceil(fontScale*26)),height=Math.max(offer?50:40,size-4)
  const {checkIn:a,checkOut:b}=form
  const [prices,keep]=useState<Record<string,CalendarDay>>({}),[failed,fail]=useState(false),[retry,reload]=useState(0)
  const room=offer?.room,shown=month.slice(0,7)
  useEffect(()=>{
    if(!room)return
    let live=true
    fail(false)
    void session.request<unknown>('rooms/'+room+'/calendar?month='+shown).then(raw=>{
      const data=calendarSchema.parse(raw)
      if(live&&data.roomId===room)keep(old=>({...old,...Object.fromEntries(data.days.map(d=>[d.date,d]))}))
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[room,shown,retry])
  const nights=a&&b>a?Array.from({length:(Date.parse(b)-Date.parse(a))/86400000},(_,i)=>prices[nextDay(a,i)]):[]
  const known=nights.length>0&&nights.every(Boolean),sum=(key:'totalVnd'|'originalVnd')=>nights.reduce((n,d)=>n+d[key],0)
  const reduced=nights.filter(d=>d?.flash).length,full=nights.some(d=>d&&!d.available)
  const holidays=[...new Set(Object.values(prices).filter(d=>d.date.startsWith(shown)&&d.holiday).map(d=>d.holiday!))]
  return <>
    <Text style={s.label}>Nhận → Trả · Giờ Việt Nam</Text>
    {offer&&<Text style={s.label}>{offer.name}</Text>}
    <Text style={s.note}>{dates(a,b)}{a&&b&&b>a?' · '+(Date.parse(b)-Date.parse(a))/86400000+' đêm':''}</Text>
    <View style={s.row}>
      <Action title="‹" label="Tháng trước" disabled={month.slice(0,7)<=today.slice(0,7)} onPress={()=>move(nextDay(month,-1).slice(0,7)+'-01')}/>
      <Text style={s.name}>Tháng {first.getUTCMonth()+1}/{first.getUTCFullYear()}</Text>
      <Action title="›" label="Tháng sau" onPress={()=>move(nextDay(month,32).slice(0,7)+'-01')}/>
    </View>
    <ScrollView horizontal><View style={{width:size*7,flexDirection:'row',flexWrap:'wrap'}}>
      {['T2','T3','T4','T5','T6','T7','CN'].map(d=><Text key={d} style={[s.note,{width:size,textAlign:'center'}]}>{d}</Text>)}
      <View style={{width:size*offset}}/>
      {Array.from({length:days},(_,i)=>{
        const day=nextDay(month,i),active=day===a||day===b,info=room?prices[day]:undefined
        return <Pressable key={day} accessibilityRole="button" accessibilityLabel={day}
          accessibilityHint={info?[info.available?vnd(info.totalVnd):'Hết phòng',info.flash&&'Flash Sale',info.holiday].filter(Boolean).join(', '):undefined} disabled={day<today}
          accessibilityState={{selected:active,disabled:day<today}} onPress={()=>set({...form,...range(a,b,day)})}
          style={{width:size,height,alignItems:'center',justifyContent:'center',borderRadius:active?size/2:0,
            backgroundColor:active?c.brand:day>a&&day<b?c.brandTint:c.canvas}}>
          <Text style={[s.label,{color:active?'white':info?.holiday?c.warning:c.textPrimary,opacity:day<today?.28:1}]}>{i+1}</Text>
          {room&&<Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{fontSize:11,fontWeight:info?.flash?'700':'500',color:active?'white':info?.flash?c.brand:c.textSecondary}}>
            {info?info.available?shortVnd(info.totalVnd):'Hết':' '}</Text>}
        </Pressable>
      })}
    </View></ScrollView>
    {offer&&<View style={{gap:4}}>
      {failed?<Action title="Chưa tải được giá · Thử lại" onPress={()=>reload(retry+1)}/>:
        <Text style={s.note}><Text style={{color:c.brand,fontWeight:'700'}}>Giá đỏ</Text>: đêm có Flash Sale. Đêm khác tính giá thường.</Text>}
      {!!holidays.length&&<Text style={[s.note,{color:c.warning}]}>Giá lễ: {holidays.join(', ')}</Text>}
      {known&&(full?<Text accessibilityRole="alert" style={s.bad}>Có đêm đã hết phòng. Chọn kỳ khác.</Text>:<>
        <Text style={s.name}>Tạm tính {vnd(sum('totalVnd'))}</Text>
        <Text style={s.note}>{reduced?'Flash Sale '+reduced+'/'+nights.length+' đêm · Tiết kiệm '+vnd(sum('originalVnd')-sum('totalVnd')):'Kỳ này không có đêm Flash Sale, tính giá thường.'}</Text>
      </>)}
    </View>}
    <Action title="Xóa ngày" onPress={()=>set({...form,checkIn:'',checkOut:''})}/>
  </>
}
