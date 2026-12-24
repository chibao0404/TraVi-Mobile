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
export type Context={expiresAt?:string,id:string,revision:number,criteria:Criteria,scope:typeof blankScope}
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
export type SavedRoom={name:string,hotel:string,imageId?:string}
export type StayIntent={rooms?:SavedRoom[],key?:string,method:'POST'|'PATCH',path:string,body:{label:string,candidateRoomIds:string[],[field:string]:unknown},criteria:Criteria,names:string[]}
export const transport=(e:unknown)=>e instanceof Error&&(['network','Aborted','Network request failed','offline'].includes(e.message)||e.name==='AbortError'||(e as {code?:string}).code==='auth/network-request-failed')
export type SearchOrigin={id:string,revision:number,label:string,criteria:Criteria,roomId?:string,update?:boolean}
export class Session {
  origin?:SearchOrigin
  private scopeEpoch=0
  // S11 and removal need their own context without changing the current search.
  async stayContext(criteria:Criteria,stayId:string){
    const ctx=await this.request<Context>('contexts','POST',{criteria,scope:{...blankScope,stayId}})
    if(ctx.scope.stayId!==stayId||!sameData(ctx.criteria,criteria))throw Error('CONTEXT_STALE')
    return ctx
  }
  assistantDraft=''
  generation=0
  private activeUid?:string
  user?:Principal
  context?:Context
  privateCache=new Map<string,unknown>()
  requests=new Set<AbortController>()
  port:Port
  constructor(port:Port){this.port=port}
  private storage=Promise.resolve()
  private submitting=false
  onReset?:(privateSession:boolean)=>void
  private listeners=new Set<()=>void>()
  subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn)}}
  snapshot=()=>this.generation
  private serial<T>(work:()=>Promise<T>){
    const task=this.storage.then(work)
    this.storage=task.then(()=>{},()=>{})
    return task
  }
  private purge(uid:string,retain=false){
    return this.serial(async()=>{
      const cache='stays.v1.'+uid,index='drafts.'+uid
      const keys=new Set([cache,index,'recovery.'+uid])
      const pointer='draft.'+uid+'.chatPending'
      // After auth expiry retain only the two opaque identifiers for owner-scoped GET.
      let lookup:string|null=null
      if(retain){
        const raw=await this.port.load(pointer)
        if(raw)try{
          const {turnId,contextId}=JSON.parse(raw)
          const identifier=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
          if(typeof turnId==='string'&&identifier.test(turnId)&&typeof contextId==='string'&&identifier.test(contextId))
            lookup=JSON.stringify({turnId,contextId,lookupOnly:true})
        }catch{}
      }
      keys.add(pointer)
      const pending=retain&&await this.port.load('booking.'+uid)
      if(!pending)keys.add('booking.'+uid)
      const stored=await this.port.load(cache)
      const drafts=await this.port.load(index)
      try{
        for(const item of JSON.parse(stored??'{}').items??[])keys.add('draft.'+uid+'.'+item.id)
      }catch{}
      try{
        for(const id of JSON.parse(drafts??'[]'))keys.add('draft.'+uid+'.'+id)
      }catch{}
      const removed=await Promise.allSettled([...keys].map(k=>this.port.save(k,null)))
      if(removed.some(item=>item.status==='rejected'))throw Error('storage')
      if(lookup)await this.port.save(pointer,lookup)
      if(!pending&&!lookup&&await this.port.load('stayOwner')===uid)await this.port.save('stayOwner',null)
    })
  }
  async bind(uid:string|undefined){
    if(uid!==this.port.uid())throw Error('obsolete')
    if(this.activeUid&&this.activeUid!==uid)await this.clear(!uid)
    const old=await this.port.load('stayOwner')
    if(uid!==this.port.uid())throw Error('obsolete')
    if(old&&old!==uid)await this.purge(old,!uid)
    if(uid!==this.port.uid())throw Error('obsolete')
    this.activeUid=uid
  }
  savePrivate(uid:string,generation:number,key:string,value:string|null,expectedTurn?:string){
    const check=()=>{if(this.port.uid()!==uid||generation!==this.generation)throw Error('obsolete')}
    return this.serial(async()=>{
      check()
      if(expectedTurn){
        const raw=await this.port.load(key)
        check()
        if(raw&&JSON.parse(raw).turnId!==expectedTurn)throw Error('obsolete')
      }
      await this.port.save('stayOwner',uid)
      const prefix='draft.'+uid+'.'
      if(key.startsWith(prefix)&&value){
        const index='drafts.'+uid
        const ids=new Set<string>(JSON.parse(await this.port.load(index)??'[]'))
        ids.add(key.slice(prefix.length))
        await this.port.save(index,JSON.stringify([...ids]))
      }
      check()
      await this.port.save(key,value)
      if(this.port.uid()!==uid||generation!==this.generation){
        await this.port.save(key,null)
        throw Error('obsolete')
      }
    })
  }
  async pendingStay():Promise<StayIntent|null>{
    const uid=this.port.uid(),gen=this.generation
    if(!uid)return null
    const raw=await this.serial(()=>this.port.load('recovery.'+uid))
    if(uid!==this.port.uid()||gen!==this.generation)throw Error('obsolete')
    return raw?JSON.parse(raw):null
  }
  async submitStay<T extends {id:string,revision:number}>(intent:StayIntent,replay=false):Promise<T>{
    const uid=this.port.uid(),gen=this.generation
    if(!uid||this.submitting)throw Error('pending')
    this.submitting=true
    try{
      const previous=await this.pendingStay()
      if(previous?!replay||!sameData(previous,intent):replay)throw Error('pending')
      const frozen=previous??JSON.parse(JSON.stringify(intent)) as StayIntent
      const write=(v:string|null)=>this.savePrivate(uid,gen,'recovery.'+uid,v)
      if(!previous)await write(JSON.stringify(frozen))
      try{
        const row=await this.request<T>(frozen.path,frozen.method,frozen.body,frozen.key)
        if(!row.id||!row.revision)throw Error('network')
        await write(null)
        return row
      }catch(e){
        if(e instanceof Error&&['INVALID_INPUT','CONTEXT_STALE','VERSION_STALE','RESULT_SET_EXPIRED','NOT_FOUND','REGISTERED_REQUIRED'].includes(e.message))await write(null)
        throw e
      }
    }finally{this.submitting=false}
  }
  get verifiedBookingUid(){return this.user?.kind==='REGISTERED'?this.activeUid:undefined}
  clear(retain=false){
    const uid=this.activeUid??this.port.uid()
    const privateSession=this.user?.kind==='REGISTERED'||!!this.origin
    this.assistantDraft=''
    this.generation++
    this.scopeEpoch++
    this.origin=undefined
    this.activeUid=undefined
    this.user=undefined
    this.context=undefined
    this.privateCache.clear()
    for(const c of this.requests)c.abort()
    this.requests.clear()
    this.port.stop()
    this.onReset?.(privateSession)
    for(const fn of this.listeners)fn()
    return uid?this.purge(uid,retain):Promise.resolve()
  }
  async request<T>(path:string,method='GET',body?:unknown,key?:string,clock?:(time:string)=>void):Promise<T>{
    const uid=this.port.uid(),generation=this.generation
    if(this.activeUid&&this.activeUid!==uid){await this.clear(!uid);throw Error('expired')}
    const check=()=>{
      if(generation!==this.generation)throw Error('obsolete')
      if(!uid||uid!==this.port.uid()){
        void this.clear(!this.port.uid()).catch(()=>{})
        throw Error('obsolete')
      }
    }
    const payload=JSON.stringify(body)
    for(const force of [false,true]){
      check()
      const token=await this.port.token(force).catch(async e=>{
        check()
        if(transport(e))throw Error('network')
        await this.clear(true)
        throw Error('expired')
      })
      check()
      const controller=new AbortController()
      this.requests.add(controller)
      try{
        const r=await this.port.send(path,method,payload,{Authorization:'Bearer '+token,...(key?{'Idempotency-Key':key}:{})},controller.signal)
          .catch(error=>{check();throw error})
        check()
        if(r.status===401)continue
        if(r.status===403){await this.clear();throw Error('FORBIDDEN')}
        const reply=await r.json()
        check()
        if(!r.ok)throw Error(reply.error?.code??'protocol')
        if(!reply.data||!reply.requestId)throw Error('protocol')
        if(reply.sourceTime)clock?.(reply.sourceTime)
        return reply.data
      }finally{this.requests.delete(controller)}
    }
    check()
    await this.clear(true)
    throw Error('expired')
  }
  startNew(origin?:SearchOrigin){
    this.scopeEpoch++
    this.assistantDraft=''
    this.origin=origin
    this.context=undefined
  }
  async identify(){
    const owner=this.port.uid()
    await this.bind(owner)
    const generation=this.generation
    const u=await this.request<Principal>('me')
    if(owner!==this.port.uid()||generation!==this.generation)throw Error('obsolete')
    if(!u.id||!['GUEST','REGISTERED'].includes(u.kind)){await this.clear();throw Error('expired')}
    if(this.user&&this.user.id!==u.id){await this.clear();throw Error('expired')}
    this.privateCache.delete('offlineOwner.'+this.port.uid())
    this.activeUid=this.port.uid()
    this.user=u
    this.privateCache.set(u.id,u)
    return u
  }
  async sync(criteria:Criteria,stayId:string|null=this.origin&&!this.origin.update?this.origin.id:null){
    const epoch=this.scopeEpoch
    if(this.context&&(this.context.scope?.stayId??null)!==stayId)this.context=undefined
    if(!this.port.uid()){
      if(this.user)await this.clear()
      await this.port.anonymous()
    }
    if(!this.user)await this.identify()
    if(epoch!==this.scopeEpoch)throw Error('obsolete')
    const previous=this.context
    const uid=this.port.uid(),generation=this.generation,revision=previous?.revision
    const guard=()=>{
      if(epoch!==this.scopeEpoch||this.generation!==generation||this.port.uid()!==uid||this.context!==previous||
        this.context?.revision!==revision)throw Error('obsolete')
    }
    const path=previous?'contexts/'+previous.id:'contexts'
    const data={criteria,scope:{...blankScope,stayId}}
    try {
      const next=await this.request<Context>(path,previous?'PATCH':'POST',previous?
        {...data,source:'FORM',proposalId:null,expectedRevision:previous.revision}:data)
      guard()
      const unchanged=previous&&next.revision===previous.revision&&sameData(next.criteria,criteria)&&sameData(next.scope,data.scope)
      if((next.scope?.stayId??null)!==stayId)throw Error('CONTEXT_STALE')
      if(!next.id||(!unchanged&&next.revision!==(previous?.revision??0)+1)||previous&&previous.id!==next.id)throw Error('network')
      // A no-op must preserve the snapshot held by concurrent PATCH requests.
      if(!unchanged)this.context=next
    }catch(e){
      if(e instanceof Error&&e.message==='expired')throw e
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
    await this.clear(true)
    try{
      await this.port.auth(register,email,password)
      if((await this.identify()).kind!=='REGISTERED')throw Error('expired')
    }catch(e){
      await this.clear(true)
      if(this.port.uid())await this.port.signOut()
      throw e
    }
    // Authentication succeeded. A context transport failure is not an auth failure.
    if(!criteria)return 'invalid'
    try{await this.sync(criteria)}
    catch(error){
      if(error instanceof Error&&error.message==='obsolete')throw error
      if(error instanceof Error&&error.message==='expired'){
        await this.clear(true)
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
    const workflow=this.privateCache.get('chat.workflow')
    if(typeof workflow==='string')await this.request('assistant/turns/'+workflow,'DELETE').catch(()=>{})
    const purge=this.clear()
    try{
      await purge
      const previous=await this.port.load('stayOwner')
      if(previous)await this.purge(previous)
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
