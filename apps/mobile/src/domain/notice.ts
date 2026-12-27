import {z} from 'zod'

export const noticeSchema=z.object({items:z.array(z.object({id:z.string(),kind:z.enum(['BOOKING','TRIP','FLASH_SALE','DAILY_WEATHER','WEATHER_ALERT','SEVERE_WEATHER','PRICE','REQUEST']),title:z.string(),body:z.string(),
  at:z.string(),unread:z.boolean(),bookingId:z.string().nullable(),
  weather:z.object({locationId:z.string(),date:z.string()}).nullish(),
  stay:z.object({roomId:z.string(),checkIn:z.string(),checkOut:z.string()}).nullish()})).max(30),
  upcoming:z.array(z.object({id:z.string(),title:z.string(),body:z.string(),at:z.string()})).max(5),unread:z.number().int().nonnegative()})
export type NoticeFeed=z.infer<typeof noticeSchema>
export type Notice=NoticeFeed['items'][number]
/** What a pressed notice leads to. */
export type NoticeTarget=Pick<Notice,'bookingId'>&Partial<Pick<Notice,'kind'|'weather'|'stay'>>
const vietnam=7*3600000,day=86400000
/** Hours within a day, then "Hôm qua", days up to a week, then dd/mm/yy. Days follow the Vietnamese calendar. */
export function ago(iso:string,now=Date.now()){
  const at=Date.parse(iso),minutes=Math.floor((now-at)/60000)
  if(minutes<1)return 'Vừa xong'
  if(minutes<60)return minutes+' phút trước'
  if(minutes<1440)return Math.floor(minutes/60)+' giờ trước'
  const days=Math.floor((now+vietnam)/day)-Math.floor((at+vietnam)/day)
  if(days<=7)return days===1?'Hôm qua':days+' ngày trước'
  const [y,m,d]=new Date(at+vietnam).toISOString().slice(0,10).split('-')
  return d+'/'+m+'/'+y.slice(2)
}
