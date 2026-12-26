import {matches} from './contract.js'
import {fail} from './http.js'

export type SignedIn={user:{id:string,kind:string}}

/** Bookings and saved stays need an account, not a guest session. */
export function registered({user}:SignedIn){
  if(user.kind!=='REGISTERED')fail(403,'REGISTERED_REQUIRED')
  return user.id
}
export function resourceId(value:unknown){
  if(!matches({type:'string',format:'uuid'},value))fail(400,'INVALID_INPUT')
  return value as string
}
export function body(rule:unknown,value:unknown){
  if(!matches(rule,value))fail(400,'INVALID_INPUT')
}
