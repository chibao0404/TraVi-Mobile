import {z} from 'zod'

export const profileSchema=z.object({displayName:z.string().nullable(),phone:z.string().nullable(),cityIds:z.array(z.string()).max(5),attributes:z.array(z.string()).max(7),version:z.number().int().nonnegative()})
export type Profile=z.infer<typeof profileSchema>
export const maxCities=5
/** Keeps the digits of a Vietnamese phone number. +84 and 84 become 0. Undefined means it is not a valid number. */
export function phoneOf(text:string){
  const digits=text.replace(/[\s.()-]/g,'').replace(/^\+?84(?=\d{9}$)/,'0')
  return digits?/^0\d{9}$/.test(digits)?digits:undefined:null
}
