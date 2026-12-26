export function valid(rule:any,x:any):boolean{
 if(rule.anyOf)return rule.anyOf.some((r:any)=>valid(r,x))
 if(rule.enum&&!rule.enum.includes(x))return false
 switch(rule.type){
 case 'null':return x===null
 case 'boolean':return typeof x==='boolean'
 case 'integer':return Number.isSafeInteger(x)&&x>=(rule.minimum??-Infinity)&&x<=(rule.maximum??Infinity)
 case 'string':return typeof x==='string'&&x.length<=(rule.maxLength??Infinity)&&
   (rule.format!=='uuid'||/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x))&&
   (rule.format!=='date'||/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x))
 case 'array':return Array.isArray(x)&&x.length<=(rule.maxItems??Infinity)&&x.every(i=>valid(rule.items,i))
 case 'object':return x!==null&&typeof x==='object'&&!Array.isArray(x)&&rule.required.every((k:string)=>Object.hasOwn(x,k))&&
   Object.keys(x).every(k=>Object.hasOwn(rule.properties,k)&&valid(rule.properties[k],x[k]))
 default:return false
 }
}
