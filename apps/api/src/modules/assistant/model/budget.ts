import type {Prisma} from '@prisma/client'

type Tx=Prisma.TransactionClient
type Usage={input:number,output:number}
type Rates={inHundredths:bigint,outHundredths:bigint}
export const fixtureRates={inHundredths:0n,outHundredths:0n}
export function microUsd(u:Usage,r:Rates){
 if(!Number.isSafeInteger(u.input)||!Number.isSafeInteger(u.output)||u.input<0||u.output<0||
    r.inHundredths<0n||r.outHundredths<0n)throw Error('BUDGET')
 return (BigInt(u.input)*r.inHundredths+BigInt(u.output)*r.outHundredths+99n)/100n
}
export type Account={scope:string,dayLimit:bigint,monthLimit:bigint}
export const fixtureAccount={scope:'sl06-fixture',dayLimit:0n,monthLimit:0n}
function periods(at:Date,account:Account){
 const day=new Date(at.toISOString().slice(0,10))
 const month=new Date(day);month.setUTCDate(1)
 return [{scope:account.scope+':day',periodStart:day,limitMicroUsd:account.dayLimit},
   {scope:account.scope+':month',periodStart:month,limitMicroUsd:account.monthLimit}]
}
// Both buckets and the corresponding usage row are committed in one transaction.
export async function reserve(tx:Tx,at:Date,account:Account,amount:bigint){
 if(amount<0n)throw Error('BUDGET')
 for(const bucket of periods(at,account)){
   const {scope,periodStart,limitMicroUsd}=bucket
   await tx.budgetBucket.upsert({where:{scope_periodStart:{scope,periodStart}},create:bucket,update:{}})
   const n=await tx.$executeRaw`UPDATE budget_bucket SET reserved_micro_usd=reserved_micro_usd+${amount}
     WHERE scope=${scope} AND period_start=${periodStart}::date
     AND reserved_micro_usd+spent_micro_usd+${amount}<=LEAST(limit_micro_usd,${limitMicroUsd})`
   if(n!==1)throw Error('BUDGET')
 }
}
export async function settle(tx:Tx,at:Date,account:Account,held:bigint,actual:bigint){
 if(actual<0n||actual>held)throw Error('BUDGET')
 for(const {scope,periodStart} of periods(at,account)){
   const r=await tx.budgetBucket.updateMany({where:{scope,periodStart,reservedMicroUsd:{gte:held}},
     data:{reservedMicroUsd:{decrement:held},spentMicroUsd:{increment:actual}}})
   if(r.count!==1)throw Error('BUDGET')
 }
}
