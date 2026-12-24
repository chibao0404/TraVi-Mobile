export const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('đ','d').trim()
const numbers:Record<string,number>={mot:1,hai:2,ba:3,bon:4,tu:4,nam:5,sau:6,bay:7,tam:8,chin:9,muoi:10}
// Resolve the count before accent folding would conflate it with Hải Phòng.
export const canonical=(text:string)=>normalize(text.normalize('NFC')
 .replace(/\b(so sanh|so sánh)\s+hai\s+phong(?=\s+(?:vua|truoc|nay|do|tren)\b)/giu,'$1 2 phong')
 .replace(/(?<!\p{L})hai\s+phòng(?!\p{L})/giu,'2 phòng')).replace(/\s+/g,' ')
 .replace(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)(?= (?:nguoi|khach|thanh vien)\b)/g,n=>String(numbers[n]))
 .replace(/\bchua bit\b/g,'chua biet')
 .replace(/\b(?:chua (?:ro|biet|co|chot)|thieu) (?:ngay |hom )?(?:ve|tra(?: phong)?)\b/g,'chua biet ngay tra')
 .replace(/(\d+)\s*(?:nghin|ngan)\b(?! sach)/g,'$1k')
// Only a complete, unambiguous sort-only instruction can waive review.
// The planner's field span is evidence of wording, never authorization.
export function explicitPriceSort(text:string){
 const q=canonical(text).replace(/[, ]+/g,' ').replace(/[.!]$/,'')
 return /^(?:(?:hay |vui long )?sap xep (?:phong )?(?:theo )?gia tang dan(?: cho phong)?|(?:tim phong )?re hon(?: cho (?:anh|toi|minh))?(?: giu (?:nguyen )?ngay(?: va so khach)?)?)$/.test(q)
}
export function veto(q:string,semanticText?:string){
 if(/\b(?:dung|khoi|ngung|ngung viec|thoi|khong(?: can| muon)?) (?:tim|kiem|goi y|chon|doi|sua|loc|cap nhat)\b/.test(q))
   return 'Mình chưa thay đổi hay tìm thêm phòng.'
 if(/(?:\bam\b|[-−–])\s*\d+(?:[.,]\d+)*\s*(?:trieu|k\b|dong|vnd|₫)|(?:^|\s)0+\s*(?:trieu|k\b|dong|vnd|₫)/.test(q))
   return 'Ngân sách cần lớn hơn 0 đồng. Bạn kiểm tra lại nhé.'
 if(/(?:\bam\b|[-−–])\s*\d{5,}|\d+[.,]\d+ (?:khach|nguoi)|\b(?:bat buoc|phai co) /.test(q))
   return 'Bạn kiểm tra lại số khách, ngân sách và điều kiện bắt buộc ở Tìm phòng nhé.'
 // Deny known out-of-scope locations. Preserve accents for ambiguous proper
 // names in semantic requests; the legacy fixture passes pre-folded text.
 const place=semanticText===undefined?q:normalize(semanticText).replace(/\s+/g,' ')
 const original=semanticText?.normalize('NFC').replace(/\s+/g,' ')
 const ambiguousCities=['Hải Phòng']
 const excluded=ambiguousCities.some(city=>{
   const folded=normalize(city)
   if(original===undefined)return place.includes(folded)
   return original.toLowerCase().includes(city.toLowerCase())||
     original.includes(folded.split(' ').map(w=>w[0].toUpperCase()+w.slice(1)).join(' '))
 })
 if(excluded||/\b(?:hue|can tho|quy nhon|vung tau|ha noi|da nang|sai gon|phu quoc|nha trang|ho chi minh|hoi an)\b/.test(place))
   return 'Hiện mình chỉ hỗ trợ Đà Lạt. Bạn muốn tìm ở Đà Lạt không?'
 const locations=place.replace(/\b(?:hien tai|thoi diem hien tai|o trang thai)\b/g,' ').replace(/\b(?:cho o(?=$|[,.?!]|\s+(?:cho|theo|tai|o|phu hop|co|trong|gan|nao|voi|gia)\b)|cho toi|o trang thai|toi da|den ngay|den khi|o tren|o day|o dau|o do|o khach san|o phong)\b/g,' ')
 for(const [,name] of locations.matchAll(/\b(?:o|tai|di toi|den) ([a-z]+(?: [a-z]+)?)/g)){
   if(name!=='da lat')return 'Hiện mình chỉ hỗ trợ Đà Lạt. Bạn muốn tìm ở Đà Lạt không?'
 }
 if(/\b(?:bat buoc|khong can|khong co|phai co)\b.*\b(?:wi-?fi|ban|tien nghi|ho boi)/.test(q))
   return 'Hãy kiểm tra yêu cầu tiện nghi ở Tìm phòng. Mình chưa đổi tiêu chí.'
}
