import {normalize} from '../intent/language.js'
import {says} from './trip-reader.js'

const nick:Record<string,string>={'tp. ho chi minh':'hồ chí minh|sài gòn|tphcm|tp hcm','sa pa':'sapa|sa pa'}
const names=(label:string)=>(nick[normalize(label)]??label.toLowerCase().split(' - ').join('|')).split('|')
/** Where the message names this city, or -1. Tones count, and a hotel called "Ciao Sài Gòn" is no city. */
export function cityIn(text:string,label:string){
  const plain=normalize(text.normalize('NFC'))
  for(const name of names(label))if(says(text,name)&&!new RegExp('\\b(?:cho|ho|bao tang|quang truong|ciao|ga) '+normalize(name)+'\\b').test(plain))return plain.indexOf(normalize(name))
  return -1
}
const before='(?:o|tai|di|sang|qua|ve|den|toi|khach san|ks|hotel|phong|resort|homestay|villa)'
/** The city a guest wants to go to: "ở Mũi Né". Used only when the model did not answer, so it knows exact names and no typing slips. */
export function goesTo(text:string,cities:string[]):string|undefined{
  const plain=normalize(text.normalize('NFC')).replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ')
  return cities.find(c=>cityIn(text,c)>=0&&names(c).some(n=>new RegExp('\\b'+before+' '+normalize(n).replace(/[^a-z0-9 ]/g,'')+'\\b').test(plain)))
}
/** The spot after "gần", as the guest wrote it: "sân bay Tân Sơn Nhất". Undefined when it is no place. */
export function nearWords(text:string):string|undefined{
  const m=/(?<!\p{L})(?:gần|cạnh|sát|đối diện|kế bên|gan|canh|doi dien|ke ben) ((?:[\p{L}\d]+ ?){1,8})/u.exec(text.normalize('NFC').replace(/\s+/g,' '))?.[1].trim()
  // "Không ở gần chợ" asks for the opposite, and "gần trung tâm" or "gần biển" have their own filters.
  if(!m||/\b(?:khong|dung|tranh|ko)\b[^,.]{0,12}\b(?:gan|canh|sat)\b/.test(normalize(text))||/^(?:trung tam|bien)\b/.test(normalize(m)))return
  const words=m.split(' '),end=words.findIndex((w,i)=>i>0&&!/^Nhất$/u.test(w)&&/^(?:o|gia|duoi|tren|cho|co|ngay|tu|va|voi|khoang|tam|khong|ko|nhat|hon|nhe|nha|di|re|duoc|thi|tai|\d.*)$/.test(normalize(w))&&!(normalize(w)==='cho'&&/^chợ$/iu.test(w)))
  const spot=(end<0?words:words.slice(0,end)).join(' '),q=normalize(spot)
  return q.length<3||/^(?:day|do|toi|minh|em|anh|nhat|hon|nhu|giong|nhau|bang|trung tam|bien|thien nhien|nui|rung|noi|cho nao|het)\b/.test(q)?undefined:spot.slice(0,36)
}
/** Hotels are stored by street and ward, so a district cannot be searched. The words are kept as the guest wrote them. */
export const districtIn=(text:string)=>/(?<!\p{L})(?:quận|huyện|quan|huyen) (?:\d{1,2}|\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)?)(?!\p{L})/u.exec(text.normalize('NFC'))?.[0]
