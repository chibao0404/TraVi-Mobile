import type {Booking} from './booking'

export type Phase='WAITING'|'UPCOMING'|'ARRIVAL'|'STAYING'|'DEPARTURE'|'ENDED'
/** `done` runs from 0 to 1 over the four steps: booked, confirmed, staying, ended. */
export type Progress={phase:Phase,title:string,note:string,done:number}
export const steps=['Đã đặt','Xác nhận','Đang ở','Kết thúc']
const HOUR=3600000,DAY=24*HOUR,zone=7*HOUR
const local=(ms:number)=>new Date(ms+zone).toISOString(),dayOf=(ms:number)=>Math.floor((ms+zone)/DAY)
const hour=(ms:number)=>local(ms).slice(11,16),date=(ms:number)=>local(ms).slice(8,10)+'/'+local(ms).slice(5,7)
const left=(ms:number)=>{
  const minutes=Math.max(1,Math.ceil(ms/60000)),d=Math.floor(minutes/1440),h=Math.floor(minutes/60)%24,m=minutes%60
  return [d&&d+' ngày',h&&h+' giờ',!d&&m&&m+' phút'].filter(Boolean).join(' ')
}
/** Where a booking is now, from its status and the hotel's hours. TraVi knows the hours, not whether the guest has really arrived.
 * Null for a booking that was cancelled or refused: it has no stay to follow. */
export function progress(b:Pick<Booking,'status'|'createdAt'|'checkInAt'|'checkOutAt'>,now:number):Progress|null{
  const from=Date.parse(b.checkInAt),to=Date.parse(b.checkOutAt)
  if(b.status!=='PENDING'&&b.status!=='CONFIRMED'||!(to>from))return null
  if(b.status==='PENDING')return {phase:'WAITING',title:'Đang chờ xác nhận',note:'Phòng được giữ trong lúc chờ.',done:0}
  const part=(start:number,end:number)=>end>start?Math.min(1,Math.max(0,(now-start)/(end-start))):0
  if(now>=to)return {phase:'ENDED',title:'Kỳ lưu trú đã kết thúc',note:'Giờ trả phòng là '+hour(to)+', '+date(to)+'. Cảm ơn bạn đã đặt phòng cùng TraVi.',done:1}
  if(now<from){
    const days=dayOf(from)-dayOf(now),done=(1+part(Date.parse(b.createdAt),from))/3
    return days?{phase:'UPCOMING',title:'Còn '+days+' ngày nữa là nhận phòng',note:'Nhận phòng từ '+hour(from)+', '+date(from)+'.',done}:
      {phase:'ARRIVAL',title:'Hôm nay bạn nhận phòng',note:'Nhận phòng từ '+hour(from)+', còn '+left(from-now)+'.',done}
  }
  const done=(2+part(from,to))/3,until='Trả phòng trước '+hour(to)+', '+date(to)+' · Còn '+left(to-now)
  if(dayOf(now)===dayOf(to))return {phase:'DEPARTURE',title:'Hôm nay bạn trả phòng',note:until+'.',done}
  return {phase:'STAYING',title:'Bạn đang trong kỳ nghỉ · Đêm '+(dayOf(now)-dayOf(from)+1)+'/'+(dayOf(to)-dayOf(from)),note:until+'.',done}
}
