import type {Prisma} from '@prisma/client'
import type {Bed} from '../modules/catalog/beds.js'

const king:Bed[]=[{type:'KING',count:1}],queen:Bed[]=[{type:'QUEEN',count:1}],double:Bed[]=[{type:'DOUBLE',count:1}]
/** The beds each interior photo shows. A room takes the beds of its own photo, so the text never argues with the picture. */
export const photoBeds:Record<string,Bed[]>={
  'i-aloft.webp':king,'i-bed2.webp':king,'i-bonn.webp':king,'i-caravelle.webp':king,'i-jw.webp':king,'i-novotel-hk.webp':king,'i-orient.webp':king,
  'i-sofitel.webp':queen,'i-trav.webp':queen,'i-kim.webp':double,
  'i-novotel-yg.webp':[{type:'QUEEN',count:1},{type:'SOFA',count:1}],
  'i-novotel.webp':[{type:'DOUBLE',count:2}],
  'i-bartis.webp':[{type:'DOUBLE',count:1},{type:'SINGLE',count:3}]
}
/** Fills the beds once. A later edit by hand is kept. Returns false when the room had them already. */
export async function giveBeds(tx:Prisma.TransactionClient,roomId:string,beds:Bed[]){
  if(await tx.roomBed.count({where:{roomId}}))return false
  await tx.roomBed.createMany({data:beds.map(b=>({roomId,...b}))})
  const has=(...types:string[])=>beds.some(b=>types.includes(b.type))
  for(const [attribute,value] of [['double_bed',has('KING','QUEEN','DOUBLE')],['single_bed',has('SINGLE')]] as const)
    await tx.roomAttribute.update({where:{roomId_attribute:{roomId,attribute}},data:{value,provenance:'CATALOG_VERIFIED',version:{increment:1}}})
  return true
}
