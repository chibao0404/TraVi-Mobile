import {HttpException} from '@nestjs/common'
import type {Prisma,PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {type envelope,fail} from './http.js'

export type Tx=Prisma.TransactionClient

/** Database time. The API and the worker compare the same clock. */
export async function clock(tx:Tx){
  const [row]=await tx.$queryRaw<{now:Date}[]>`SELECT clock_timestamp() AS now`
  return row.now
}
/** One consistent snapshot for a page. Anything unexpected becomes 503. */
export async function readOnly<T>(db:PrismaClient,work:(tx:Tx)=>Promise<T>){
  try{return await db.$transaction(work,{isolationLevel:'RepeatableRead'})}
  catch(e){if(e instanceof HttpException)throw e
    return fail(503,'SERVICE_UNAVAILABLE')}
}
/** Writes. Retries only a deadlock or a serialization conflict. */
export async function transaction<T>(db:PrismaClient,work:(tx:Tx)=>Promise<T>):Promise<T>{
  for(let attempt=0;;attempt++){
    try{return await db.$transaction(work,{isolationLevel:'ReadCommitted',maxWait:3000,timeout:12000})}
    catch(e:any){
      if(e instanceof HttpException)throw e
      const code=e.meta?.code??e.meta?.driverAdapterError?.cause?.originalCode
      if(attempt>=2||!(e.code==='P2034'||['40001','40P01'].includes(code)))fail(503,'SERVICE_UNAVAILABLE')
      await pause((attempt+1)*25+Math.random()*40)
    }
  }
}
export function checkKey(key:string){
  if(typeof key!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(key))fail(400,'INVALID_INPUT')
}
/** Runs one write once for each Idempotency-Key and replays its answer after that. */
export function mutate(db:PrismaClient,ownerId:string,operation:string,key:string,input:object,run:(tx:Tx)=>Promise<ReturnType<typeof envelope>>){
  checkKey(key)
  const requestHash=createHash('sha256').update(operation+JSON.stringify(input,[...Object.keys(input),'quantity'].sort())).digest('hex')
  return transaction(db,async tx=>{
    const scope={ownerId,operation,key}
    await tx.requestKey.createMany({data:[{...scope,requestHash,state:'PROCESSING'}],skipDuplicates:true})
    await tx.$queryRaw`SELECT state FROM request_key WHERE owner_id=${ownerId}::uuid AND operation=${operation} AND key=${key} FOR UPDATE`
    const where={ownerId_operation_key:scope}
    const record=await tx.requestKey.findUniqueOrThrow({where})
    if(record.requestHash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT')
    if(record.responseJson)return record.responseJson
    const result=await run(tx)
    await tx.requestKey.update({where,data:{state:'SUCCEEDED',resourceId:(result.data as {id:string}).id,responseJson:result as Prisma.InputJsonValue}})
    return result
  })
}
