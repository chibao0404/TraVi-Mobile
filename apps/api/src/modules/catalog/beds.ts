export const bedTypes=['KING','QUEEN','DOUBLE','SINGLE','SOFA'] as const
export type BedType=typeof bedTypes[number]
/** option groups the beds of one choice. Left out for the first. */
export type Bed={type:BedType,count:number,option?:number}
/** Guests one bed sleeps. */
export const sleeps:Record<BedType,number>={KING:2,QUEEN:2,DOUBLE:2,SINGLE:1,SOFA:1}
const names:Record<BedType,string>={KING:'giường King',QUEEN:'giường Queen',DOUBLE:'giường Double',SINGLE:'giường đơn',SOFA:'sofa giường'}
/** "1 giường Double hoặc 2 giường đơn". Beds of one choice are joined with "và". */
export const bedText=(beds:Bed[])=>[...Map.groupBy(beds,b=>b.option??1).values()].map(list=>list.map(b=>b.count+' '+names[b.type]).join(' và ')).join(' hoặc ')
/** The widest bed first, so every screen lists them in one order. */
export const inOrder=(rows:{type:string,count:number,option:number}[]):Bed[]=>[...rows].sort((a,b)=>a.option-b.option||bedTypes.indexOf(a.type as BedType)-bedTypes.indexOf(b.type as BedType))
  .map(({type,count,option})=>({type:type as BedType,count,...(option>1?{option}:{})}))
