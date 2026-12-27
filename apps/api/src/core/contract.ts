import {createRequire} from 'node:module'

const local = createRequire(import.meta.url)
export const schemas = local('../../../../packages/contracts/spec/openapi.json').components.schemas
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Only the schema keywords used by ContextCreate, ContextUpdate and DetachRequest.
export function matches(rule:any, value:any):boolean {
  if(rule.$ref)return matches(schemas[rule.$ref.split('/').pop()],value)
  if(rule.anyOf)return rule.anyOf.some((r:unknown)=>matches(r,value))
  switch(rule.type){
    case 'null':return value===null
    case 'object':return !!value && typeof value==='object' && !Array.isArray(value)
      // An optional field may be missing, but a wrong value is refused like in a required one.
      && Object.keys(value).every(k=>Object.hasOwn(rule.properties,k)&&(value[k]===undefined||matches(rule.properties[k],value[k])))
      && rule.required.every((k:string)=>Object.hasOwn(value,k)&&matches(rule.properties[k],value[k]))
    case 'array':return Array.isArray(value)&&value.length<=rule.maxItems&&(!rule.uniqueItems||new Set(value).size===value.length)&&value.every(v=>matches(rule.items,v))
    case 'integer':return Number.isSafeInteger(value)&&value>=rule.minimum&&value<=rule.maximum
    case 'number':return Number.isFinite(value)&&value>=rule.minimum&&value<=rule.maximum
    case 'boolean':return typeof value==='boolean'
    case 'string':
      if(typeof value!=='string')return false
      if(rule.format==='uuid')return uuid.test(value)
      if(rule.format==='date')return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))
        && new Date(value).toISOString().startsWith(value)
      if(rule.format==='date-time')return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)&&Number.isFinite(Date.parse(value))
      if(rule.maxLength&&!rule.enum)return value.length>=(rule.minLength??0)&&value.length<=rule.maxLength
        &&(!rule.pattern||new RegExp(rule.pattern).test(value))
      return rule.enum?.includes(value)===true
    default:return false
  }
}
