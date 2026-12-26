import {fail} from './http.js'

export function money(n:bigint){
  if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))fail(503,'SERVICE_UNAVAILABLE')
  return Number(n)
}
