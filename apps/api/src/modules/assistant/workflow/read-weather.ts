import type {WeatherService} from '../../weather/weather.service.js'
import type {Draft} from './draft-answer.js'
import type {Turn} from './turn-state.js'

export async function readWeather(weather:WeatherService,{criteria:c,revision}:Turn,{out,evidence,action}:Draft){
  const w=await weather.get({locationId:c.locationId,checkIn:c.checkIn,checkOut:c.checkOut,contextRevision:String(revision)})
  if(!w.fetchedAt||!w.days.length){out.status='DEGRADED';out.summary='Chưa có dự báo cho kỳ này.'}
  else{
    out.summary=(w.status==='STALE'?'Dự báo cũ. ':'')+'Có dự báo '+w.days.length+'/'+(w.days.length+w.missingDates.length)+' ngày, tính cả ngày trả phòng.'
    if(w.missingDates.length){
      const missing=w.missingDates.slice(0,5).map(date=>date.split('-').reverse().join('/'))
      out.summary+=' Chưa có dự báo cho '+missing.join(', ')+(w.missingDates.length>5?' và '+(w.missingDates.length-5)+' ngày khác':'')+'.'
    }
    const peak=w.days.filter(d=>d.rainProbabilityPct!==null).sort((a,b)=>b.rainProbabilityPct!-a.rainProbabilityPct!)[0]
    if(peak)out.summary+=' Trong các ngày có số liệu, '+peak.date.split('-').reverse().slice(0,2).join('/')+' có khả năng mưa cao nhất ('+peak.rainProbabilityPct+'%).'
    evidence('WEATHER',c.locationId,null,w.days.slice(0,16).map(d=>d.date+' · '+(d.rainProbabilityPct===null?'—':d.rainProbabilityPct+'%')+' · '+(d.weatherCode??'')).join('\n'),w.fetchedAt)
    out.warnings.push(w.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo')
    action('VIEW_WEATHER',c.locationId,'Xem thời tiết đầy đủ')
  }
}
