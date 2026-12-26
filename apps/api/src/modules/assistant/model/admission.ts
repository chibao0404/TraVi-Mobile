import type {Prisma} from '@prisma/client'

export const active=new Map<string,string>()
// Called while holding the same admission lock in both text and media controllers.
export async function detached(tx:Prisma.TransactionClient){
 const ids=[...active.values()]
 if(!ids.length)return 0
 const current=await tx.conversationTurn.count({where:{id:{in:ids},state:'PROCESSING'}})
 return ids.length-current
}
export function occupied(owner:string){return active.has(owner)||active.size>=2}
export const lockAdmission=(tx:Prisma.TransactionClient)=>tx.$executeRaw`SELECT pg_advisory_xact_lock(600610)`
