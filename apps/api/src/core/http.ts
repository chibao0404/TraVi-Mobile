import {HttpException} from '@nestjs/common'
import {randomUUID} from 'node:crypto'

export function fail(status:number, code:string,field?:string):never {
  throw new HttpException({requestId:randomUUID(),error:{code,message:'Không thể xử lý yêu cầu.',
    retryable:status===503,retryAfterMs:null,fieldErrors:field?[{field,message:'Giá trị không hợp lệ.'}]:[]}},status)
}
export function invalid():never {return fail(400,'INVALID_INPUT')}
export function missing():never {return fail(404,'NOT_FOUND')}
export function envelope(data:unknown,version:number|null=null){
  return {requestId:randomUUID(),data,version,sourceTime:new Date().toISOString()}
}
