import {canonical} from '../intent/language.js'

/** Kilometres from the centre or from the named place. A missing end is open. */
export type Band={min:number|null,max:number|null}
const size='(\\d+(?:[.,]\\d+)?)',unit='(km|kilomet|ki lo met|cay so|cay|m|met)\\b'
const range=new RegExp(size+' ?(km|m)? ?(?:-|–|—|den|toi|~) ?'+size+' ?'+unit),single=new RegExp(size+' ?'+unit)
const least=/\b(?:tren|hon|it nhat|toi thieu|xa hon|tu) *(?:khoang )?$/,most=/\b(?:duoi|trong|trong vong|ban kinh|toi da|khong qua|gan hon|it hon|nho hon|chua den|chua toi) *(?:khoang )?$/
/** "cách trung tâm 3-4km", "dưới 2km", "trên 5 km". "Khoảng 3 km" allows one kilometre either way. */
export function bandOf(text:string):Band|undefined{
  const q=canonical(text),km=(n:string,u?:string)=>+n.replace(',','.')/(u==='m'||u==='met'?1000:1)
  const two=range.exec(q)
  if(two){
    const ends=[km(two[1],two[2]??two[4]),km(two[3],two[4])].sort((a,b)=>a-b)
    return {min:ends[0],max:ends[1]}
  }
  const one=single.exec(q)
  if(!one)return
  const n=km(one[1],one[2]),before=q.slice(0,one.index)
  if(most.test(before)||/^ ?(?:tro lai|tro xuong|do lai)\b/.test(q.slice(one.index+one[0].length)))return {min:null,max:n}
  if(least.test(before)||/^ ?tro len\b/.test(q.slice(one.index+one[0].length)))return {min:n,max:null}
  return n<=1?{min:null,max:n}:{min:n-1,max:n+1}
}
/** A distance from somewhere TraVi has no position for, such as the sea or the airport. */
export function unknownFrom(text:string){
  const q=canonical(text)
  if(!bandOf(text)||/\btrung tam\b/.test(q))return
  if(/\bcach (?:cho |vi tri )?(?:toi|minh|day|em|anh|cua toi)\b/.test(q))return 'vị trí hiện tại của bạn'
  return /\bcach (?!(?:khoang|tam|chung|duoi|tren|hon|do|nhau|toi da|toi thieu|\d))[a-z]/.test(q)?somewhere:undefined
}
export const somewhere='khoảng cách tới nơi bạn nêu'
/** How far outside the band a hotel is. Zero when it fits. */
export const outside=(b:Band,km:number)=>b.min!==null&&km<b.min?b.min-km:b.max!==null&&km>b.max?km-b.max:0
const n=(x:number)=>x.toLocaleString('vi-VN')
export const bandText=({min,max}:Band)=>min===null?'tối đa '+n(max!)+' km':max===null?'từ '+n(min)+' km trở lên':n(min)+'–'+n(max)+' km'
