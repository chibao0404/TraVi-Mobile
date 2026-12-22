export const blankScope={bookingId:null,stayId:null as string|null,roomId:null,imageId:null,imageVersion:null}
export const draft={locationId:'139b691a-1e30-5734-83cf-32e30503cf14',checkIn:null as string|null,
  checkOut:null as string|null,guests:2 as number|null,budgetTotalVnd:null as number|null,mandatory:[] as string[],preferences:[] as {attribute:string,value:boolean,source:'FORM'|'IMAGE_CONFIRMED',analysisId:string|null}[],sort:'RELEVANCE'}
export type Criteria=typeof draft
type Form={locationId?:string,filters?:Pick<Criteria,'mandatory'|'preferences'|'sort'>,checkIn:string,checkOut:string,guests:string,budgetTotalVnd:string}
export function validateDraft(form:Form,now=Date.now()){
  const {checkIn:a,checkOut:b,guests,budgetTotalVnd:money}=form
  const errors:Partial<Record<keyof Form,string>>={}
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(now)
  for(const key of ['checkIn','checkOut'] as const){
    const value=form[key]
    if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||
      !new Date(value).toISOString().startsWith(value)))errors[key]='home.badDate'
  }
  if(a&&!errors.checkIn&&a<today)errors.checkIn='home.past'
  if(a&&b&&!errors.checkIn&&!errors.checkOut){
    if(b<=a)errors.checkOut='home.order'
    else if(Date.parse(b)-Date.parse(a)>366*86400000)errors.checkOut='home.duration'
  }
  if(guests&&!/^([1-9]|1\d|20)$/.test(guests))errors.guests='home.guestRange'
  if(!/^\d*$/.test(money)||!Number.isSafeInteger(+money))errors.budgetTotalVnd='home.budgetRange'
  const criteria:Criteria|null=Object.keys(errors).length?null:{
    ...draft,...form.filters,locationId:form.locationId??draft.locationId,checkIn:a||null,checkOut:b||null,guests:guests?+guests:null,budgetTotalVnd:money?+money:null
  }
  return {errors,criteria}
}
export type Context={id:string,revision:number,criteria:Criteria,scope:typeof blankScope}
export type Principal={id:string,kind:'GUEST'|'REGISTERED',email:string|null}
export type Binding={installationId:string,bindingVersion:number,token:string}
export interface Port {
  uid():string|undefined
  token(force:boolean):Promise<string>
  auth(register:boolean,email:string,password:string):Promise<void>
  anonymous():Promise<void>
  stop():void
  signOut():Promise<void>
  send(path:string,method:string,body:string|undefined,headers:Record<string,string>,signal:AbortSignal):Promise<Response>
  load(key:string):Promise<string|null>
  save(key:string,value:string|null):Promise<void>
}
export type Intent={action:'save'|'quote',sourceRoute:'home',contextId?:string,revision?:number,
  selectedRoomIds:string[],scroll:number,fingerprint:string}
export function resume(intent:Intent,criteria:Criteria,ids:string[]){
  return intent?.sourceRoute==='home' && ['save','quote'].includes(intent.action)
    && intent.fingerprint===JSON.stringify(criteria)&&intent.selectedRoomIds.length<=3
    && new Set(intent.selectedRoomIds).size===intent.selectedRoomIds.length
    && intent.selectedRoomIds.every(id=>ids.includes(id))?intent:null
}
export function toggle(ids:string[],id:string){
  return ids.includes(id)?ids.filter(x=>x!==id):ids.length===3?ids:[...ids,id]
}
function sameData(a:unknown,b:unknown):boolean{
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
  return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([key,v])=>
    Object.hasOwn(b,key)&&sameData(v,(b as Record<string,unknown>)[key]))
}
export class Session {
  generation=0
  private activeUid?:string
  user?:Principal
  context?:Context
  privateCache=new Map<string,unknown>()
  requests=new Set<AbortController>()
  port:Port
  constructor(port:Port){this.port=port}
  clear(){
    this.generation++
    this.activeUid=undefined
    this.user=undefined
    this.context=undefined
    this.privateCache.clear()
    for(const c of this.requests)c.abort()
    this.requests.clear()
    this.port.stop()
  }
  async request<T>(path:string,method='GET',body?:unknown,key?:string):Promise<T>{
    const uid=this.port.uid(),generation=this.generation
    if(this.activeUid&&this.activeUid!==uid){this.clear();throw Error('expired')}
    const check=()=>{if(!uid||uid!==this.port.uid()||generation!==this.generation)throw Error('obsolete')}
    const payload=JSON.stringify(body)
    for(const force of [false,true]){
      check()
      const token=await this.port.token(force).catch(()=>{throw Error('expired')})
      check()
      const controller=new AbortController()
      this.requests.add(controller)
      try{
        const r=await this.port.send(path,method,payload,{Authorization:'Bearer '+token,...(key?{'Idempotency-Key':key}:{})},controller.signal)
        check()
        if(r.status===401)continue
        const reply=await r.json()
        check()
        if(!r.ok)throw Error(reply.error?.code??'network')
        if(!reply.data||!reply.requestId)throw Error('network')
        return reply.data
      }finally{this.requests.delete(controller)}
    }
    throw Error('expired')
  }
  async identify(){
    const u=await this.request<Principal>('me')
    if(!u.id||!['GUEST','REGISTERED'].includes(u.kind))throw Error('expired')
    if(this.user&&this.user.id!==u.id)this.clear()
    this.activeUid=this.port.uid()
    this.user=u
    this.privateCache.set(u.id,u)
    return u
  }
  async sync(criteria:Criteria,stayId:string|null=null){
    if(!this.port.uid()){
      if(this.user)this.clear()
      await this.port.anonymous()
    }
    if(!this.user)await this.identify()
    const previous=this.context
    const uid=this.port.uid(),generation=this.generation,revision=previous?.revision
    const guard=()=>{
      if(this.generation!==generation||this.port.uid()!==uid||this.context!==previous||
        this.context?.revision!==revision)throw Error('obsolete')
    }
    const path=previous?'contexts/'+previous.id:'contexts'
    const data={criteria,scope:{...blankScope,stayId}}
    try {
      const next=await this.request<Context>(path,previous?'PATCH':'POST',previous?
        {...data,source:'FORM',proposalId:null,expectedRevision:previous.revision}:data)
      guard()
      const unchanged=previous&&next.revision===previous.revision&&sameData(next.criteria,criteria)&&sameData(next.scope,data.scope)
      if(!next.id||(!unchanged&&next.revision!==(previous?.revision??0)+1)||previous&&previous.id!==next.id)throw Error('network')
      // A no-op must preserve the snapshot held by concurrent PATCH requests.
      if(!unchanged)this.context=next
    }catch(e){
      guard()
      if(previous&&e instanceof Error&&e.message==='CONTEXT_STALE'){
        const fresh=await this.request<Context>(path)
        guard()
        if(fresh.id!==previous.id||fresh.revision<=previous.revision)throw Error('network')
        this.context=fresh
      }
      throw e
    }
  }
  async login(register:boolean,email:string,password:string,criteria:Criteria|null){
    this.clear()
    try{
      await this.port.auth(register,email,password)
      if((await this.identify()).kind!=='REGISTERED')throw Error('expired')
    }catch(e){
      this.clear()
      if(this.port.uid())await this.port.signOut()
      throw e
    }
    // Authentication succeeded. A context transport failure is not an auth failure.
    if(!criteria)return 'invalid'
    try{await this.sync(criteria)}
    catch(error){
      if(error instanceof Error&&error.message==='obsolete')throw error
      if(error instanceof Error&&error.message==='expired'){
        this.clear()
        if(this.port.uid())await this.port.signOut()
        throw error
      }
      return 'unsynced'
    }
    return 'ready'
  }
  async detach(){
    const pending=await this.port.load('pendingDetach')
    if(!pending)return true
    const b:Binding=JSON.parse(pending)
    if(!/^[a-f0-9-]{36}$/i.test(b.installationId)||!Number.isSafeInteger(b.bindingVersion)||!b.token)return false
    const r=await this.port.send('devices/'+b.installationId,'DELETE',JSON.stringify({bindingVersion:b.bindingVersion}),
      {'X-Device-Detach-Token':b.token},new AbortController().signal)
    const reply=await r.json()
    const ack=r.ok&&reply.data?.ok===true
    if((ack||reply.error?.code==='VERSION_STALE')&&await this.port.load('pendingDetach')===pending)
      await this.port.save('pendingDetach',null)
    return ack
  }
  async logout(){
    this.clear()
    try{
      await this.port.save('loggedOut','1')
      const raw=await this.port.load('deviceBinding')
      if(raw){
        const {installationId,bindingVersion,token}=JSON.parse(raw)
        await this.port.save('pendingDetach',JSON.stringify({installationId,bindingVersion,token}))
        await this.port.save('deviceBinding',null)
      }
      return await this.detach().catch(()=>false)
    }finally{
      await this.port.signOut()
      await this.port.save('loggedOut',null)
    }
  }
}
