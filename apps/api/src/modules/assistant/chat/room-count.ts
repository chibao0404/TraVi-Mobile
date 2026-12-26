import {maxRooms} from '../../catalog/combos.js'
import {normalize} from '../intent/language.js'

const words:Record<string,number>={'một':1,'hai':2,'ba':3,'bốn':4,'năm':5,'sáu':6,'bảy':7,'tám':8,'mot':1,'bon':4,'nam':5,'sau':6,'bay':7,'tam':8}
const number='(\\d{1,2}|'+Object.keys(words).join('|')+')',value=(x:string)=>words[x]??Number(x)
// "2 phòng ngủ", "2 phòng này" and "Hải Phòng" are not a number of rooms to book.
const room='(?:phòng|phong)(?!\\p{L})(?!\\s+(?:ngủ|ngu|tắm|tam|này|nay|đó|do|kia|trên|tren|khác|khac|gym|họp|hop|nào|nao)(?!\\p{L}))',edge='(?<!\\p{L})'
const at=(rule:string)=>new RegExp(edge+rule,'u')
const more=at('(?:thêm|them|tăng thêm|tang them|tăng|tang)\\s+(?:'+number+'\\s+)?'+room),less=at('(?:bớt|bot|giảm bớt|giam bot|giảm|giam|bỏ bớt|bo bot)\\s+(?:'+number+'\\s+)?'+room)
const exact=[at('(?:số phòng|so phong)\\s+(?:là|la|lên|len|xuống|xuong|còn|con|thành|thanh)?\\s*'+number+'(?!\\p{L}|\\d)'),at(number+'\\s+'+room)]
/** The number of rooms a message asks for, or null. "Thêm" and "bớt" count from the current number.
 * Read by the server, never by a model. */
export function roomCount(text:string,current:number){
  const t=text.normalize('NFC').toLowerCase()
  if(/\bso sanh\b|\b(?:goi y|de xuat|liet ke)\b/.test(normalize(t))&&!/\d+\s*(?:nguoi|khach)/.test(normalize(t)))return null
  const up=t.match(more),down=t.match(less)
  // "Thêm phòng có bồn tắm" describes a room. Only a bare "thêm phòng" adds one.
  const bare=(m:RegExpMatchArray)=>!m[1]&&!/^\s*(?:nữa|nua|đi|di|nhé|nhe|giúp|giup|cho|với|voi|[.!,]|$)/u.test(t.slice(m.index!+m[0].length))
  if(up&&!bare(up))return current+(up[1]?value(up[1]):1)
  if(down&&!bare(down))return Math.max(1,current-(down[1]?value(down[1]):1))
  // Without tones "hai phong" may be the city.
  for(const rule of exact){const m=t.match(rule);if(m&&!(m[1]==='hai'&&/hai phong/.test(t)))return value(m[1])}
  return null
}
/** The room count for the next search. One that no longer fits a smaller group follows the group. */
export function roomsFor(count:number|null,current:number|undefined,guests:number|null):{rooms?:number}{
  if(count!==null)return {rooms:count}
  return current?{rooms:guests?Math.min(current,guests):current}:{}
}
export const noRooms=(rooms:number,guests:number)=>rooms>1?'Chưa có khách sạn nào còn đủ '+rooms+' phòng cho '+guests+' khách với nhu cầu này.':
  'Không có phòng nào đủ chỗ cho '+guests+' khách trong 1 phòng. Bạn có thể tăng số phòng.'
/** What to say when the number cannot work, or null. */
export const badCount=(rooms:number,guests:number|null)=>rooms<1||rooms>maxRooms?'Mỗi đơn đặt được từ 1 đến '+maxRooms+' phòng. Bạn chọn lại số phòng nhé.':
  guests&&rooms>guests?rooms+' phòng cần ít nhất '+rooms+' khách. Bạn chọn lại số phòng hoặc số khách nhé.':null
