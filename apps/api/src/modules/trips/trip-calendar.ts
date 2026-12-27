import type {Plan} from './trip-planner.js'

const names:Record<string,string>={CHECK_IN:'Nhận phòng',CHECK_OUT:'Trả phòng',MEAL:'Ăn uống'}
const escape=(text:string)=>text.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n')
/** Lines may hold 75 bytes. A longer one continues after a line break and a space. */
function fold(line:string){
  const out:string[]=[]
  let part='',size=0
  for(const char of line){
    const bytes=Buffer.byteLength(char)
    if(size+bytes>73){out.push(part);part='';size=0}
    part+=char;size+=bytes
  }
  return [...out,part].join('\r\n ')
}
const utc=(at:Date)=>at.toISOString().replace(/[-:]|\.\d{3}/g,'')
/** Vietnam has one time zone and no daylight saving. */
const local=(date:string,time:string)=>utc(new Date(date+'T'+time+':00+07:00'))
/** An iCalendar file with one event for each step. Importing a newer version updates the same events. */
export function tripCalendar(trip:{id:string,title:string,version:number,updatedAt:Date},plan:Plan){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TraVi//Trip//VI','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+escape(trip.title)]
  for(const day of plan.days)for(const item of day.items){
    const {place}=item,hotel=plan.lodging?.hotelName
    const title=place?(item.kind==='MEAL'?names.MEAL+': ':'')+place.name:names[item.kind]+(hotel?': '+hotel:'')
    const about=[item.travelMinutes?'Đi khoảng '+item.travelMinutes+' phút':'',place?.description??'',place?'Gợi ý từ TraVi. Kiểm tra lại giờ và giá trước khi đi.':''].filter(Boolean).join('\n')
    lines.push('BEGIN:VEVENT','UID:'+[trip.id,day.date,place?.id??item.kind].join('-')+'@travi','SEQUENCE:'+trip.version,'DTSTAMP:'+utc(trip.updatedAt),
      'DTSTART:'+local(day.date,item.start),'DTEND:'+local(day.date,item.end),'SUMMARY:'+escape(title),
      'LOCATION:'+escape(place?place.name+', '+place.address:[hotel,plan.label].filter(Boolean).join(', ')),...(about?['DESCRIPTION:'+escape(about)]:[]),'END:VEVENT')
  }
  return [...lines,'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n'
}
