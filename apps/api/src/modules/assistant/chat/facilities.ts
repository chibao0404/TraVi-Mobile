import {canonical,normalize} from '../intent/language.js'

/** Facilities of the building a guest can ask for. `words` are how guests say it, `names` how the source page lists it. */
const known={
  pool:{label:'bể bơi',words:['be boi','ho boi','swimming pool','pool'],names:/^bể bơi/i},
  parking:{label:'bãi đỗ xe',words:['bai do xe','cho dau xe','bai dau xe','cho do xe','bai xe','cho de xe','bai giu xe','cho gui xe'],names:/^bãi đỗ xe/i},
  elevator:{label:'thang máy',words:['thang may'],names:/^thang máy/i},
  gym:{label:'phòng gym',words:['gym','phong tap','fitness'],names:/^phòng gym/i},
  spa:{label:'spa',words:['spa','massage','mat xa'],names:/^(spa|massage)/i},
  sauna:{label:'xông hơi',words:['xong hoi','sauna'],names:/^xông hơi/i},
  shuttle:{label:'đưa đón sân bay',words:['dua don','don san bay'],names:/^đưa đón sân bay/i},
  beach:{label:'gần biển',words:['gan bien','sat bien','giap bien','canh bien','ven bien','bai bien rieng'],names:/^(gần biển|giáp biển|bãi biển riêng)/i},
  family:{label:'phòng gia đình',words:['phong gia dinh'],names:/^phòng gia đình/i},
  karaoke:{label:'karaoke',words:['karaoke'],names:/^karaoke/i},
  tennis:{label:'sân tennis',words:['tennis'],names:/^sân tennis/i},
  meeting:{label:'phòng họp',words:['phong hop'],names:/^phòng họp/i},
  accessible:{label:'tiện nghi cho người khuyết tật',words:['nguoi khuyet tat','xe lan'],names:/người khuyết tật/i}
}
export type Facility=keyof typeof known
const all=Object.keys(known) as Facility[]
export const facilityKeys:readonly Facility[]=all
export const facilityLabel=(key:Facility)=>known[key].label
/** What a message asks for. "không cần bể bơi" asks for nothing. */
export function facilitiesOf(text:string):Facility[]{
  const q=normalize(canonical(text))
  return all.filter(key=>!takesBack(text,known[key].words.join('|'))&&known[key].words.some(w=>new RegExp('\\b'+w+'\\b').test(q)&&!new RegExp('\\b(?:khong|dung|chang|khoi) (?:(?:can|muon|phai|thich|o|co) )*'+w+'\\b').test(q)))
}
const stop='(?:(?:khong|dung|chang|khoi) (?:(?:can|muon|phai|thich|co|dieu kien|yeu cau|tieu chi) )*(?:can|muon|thich|dieu kien|yeu cau|tieu chi)|khoi|bo(?: (?:dieu kien|yeu cau|tieu chi|phan|loc))?) (?:(?:co|phai) )*'
/** True when a message takes back an earlier wish: "không cần bể bơi nữa", "bỏ điều kiện bể bơi". */
export const takesBack=(text:string,words:string)=>{const q=normalize(canonical(text));return new RegExp('\\b'+stop+'(?:'+words+')\\b').test(q)||new RegExp('\\bkhong (?:co )?(?:'+words+') (?:nua )?cung duoc\\b').test(q)}
export const droppedFacilities=(text:string)=>all.filter(key=>takesBack(text,known[key].words.join('|')))
/** The source's own words for one facility, such as "Bể bơi trong nhà". Undefined when it is not listed. */
export const listed=(names:readonly string[],key:Facility)=>names.find(n=>known[key].names.test(n))
