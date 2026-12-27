import test from 'node:test'
import assert from 'node:assert/strict'
import {Session} from '../src/core/session/session.ts'
import {draft,validateDraft} from '../src/domain/criteria.ts'
import {resume} from '../src/domain/pending-action.ts'
import {toggle} from '../src/domain/catalog.ts'
import {t,localDate,vnd,timestamp} from '../src/core/i18n/vi.ts'

const ok=data=>Response.json({requestId:'fixture',data})
const expired=()=>Response.json({}, {status:401})
function fixture(){
  const calls=[],vault=new Map()
  let uid='A'
  const port={
    uid:()=>uid,token:async force=>force?'renewed':'old',
    auth:async register=>{uid=register?'new':'existing'},
    anonymous:async()=>{uid='guest'},
    stop(){calls.push('stop')},signOut:async()=>{uid=null},
    load:async k=>vault.get(k),save:async(k,v)=>vault.set(k,v),
    send:async(path,method,body,headers)=>{
      calls.push({path,method,body,headers})
      return ok(path==='me'?{id:uid,kind:'REGISTERED',email:null}:{id:'context-'+uid,revision:1,criteria:draft})
    }}
  return {session:new Session(port),port,calls,vault}
}
for(const register of [false,true])test('returnTo / '+(register?'register':'existing'),async()=>{
  const {session,calls}=fixture()
  session.privateCache.set('A','private')
  session.context={id:'A',revision:2,scope:{bookingId:'private-A'}}
  const criteria={...draft,checkIn:'2026-12-25',checkOut:'2026-12-27',guests:3,budgetTotalVnd:2000000}
  await session.login(register,'local@example.test','never-forward',criteria)
  assert.equal(session.privateCache.has('A'),false)
  assert.equal(session.context.id,register?'context-new':'context-existing')
  assert.deepEqual(calls.slice(1).map(c=>c.path),['me','contexts'])
  assert.equal(JSON.stringify(calls).includes('never-forward'),false)
  assert.deepEqual(JSON.parse(calls[2].body),{criteria,scope:{bookingId:null,stayId:null,roomId:null,imageId:null,imageVersion:null}})
})
test('a first visit opens one guest session and an expired account keeps its recovery data',async()=>{
  const {session,port}=fixture()
  let entered=0
  const anonymous=port.anonymous
  port.anonymous=async()=>{entered++;await anonymous()}
  await port.signOut()
  await Promise.all([session.guest(),session.guest(),session.sync({...draft,checkIn:'2026-12-25',checkOut:'2026-12-27'})])
  assert.equal(entered,1)
  assert.equal(session.user.id,'guest')
  const other=fixture()
  await other.port.signOut()
  other.vault.set('stayOwner','A').set('booking.A','pending')
  await assert.rejects(other.session.guest(),/expired/)
  assert.equal(other.vault.get('booking.A'),'pending')
  assert.equal(other.port.uid(),null)
})
test('returnTo validates source, selection, fingerprint and scroll',()=>{
  const ids=['a','b','c','d']
  for(let i=0;i<=3;i++){
    const selectedRoomIds=ids.slice(0,i)
    const intent={action:'save',sourceRoute:'home',selectedRoomIds,scroll:133,fingerprint:JSON.stringify(draft)}
    assert.deepEqual(resume(intent,draft,ids),intent)
    assert.equal(resume({...intent,sourceRoute:'external'},draft,ids),null)
    assert.equal(resume(intent,{...draft,guests:5},ids),null)
  }
  assert.equal(toggle(ids.slice(0,3),'d').length,3)
})
test('credential failure and network error do not open a session',async()=>{
  for(const reason of ['auth/invalid-credential','auth/network-request-failed']){
    const {session,port}=fixture()
    port.auth=async()=>{throw Error(reason)}
    await assert.rejects(session.login(false,'','',draft))
    assert.equal(session.user,undefined)
  }
})
test('refresh once, same payload and mutation key',async()=>{
  for(const reject of [true,false]){
    const {session,port}=fixture(),headers=[]
    port.send=async(_p,_m,b,h)=>{
      headers.push([b,h['Idempotency-Key'],h.Authorization])
      return reject||headers.length===1?expired():ok({ok:true})
    }
    const p=session.request('fixture','POST',draft,'fixture-request-key')
    if(reject)await assert.rejects(p,/expired/)
    else assert.ok((await p).ok)
    assert.equal(headers.length,2)
    assert.deepEqual(headers[0].slice(0,2),headers[1].slice(0,2))
    assert.equal(headers[1][2],'Bearer renewed')
  }
})
test('late response cannot restore private cache after logout',async()=>{
  const {session,port}=fixture()
  let release
  port.send=()=>new Promise(r=>{release=r})
  const read=session.identify()
  await new Promise(r=>setImmediate(r))
  await session.logout()
  release(ok({id:'A',kind:'REGISTERED'}))
  await assert.rejects(read,/obsolete/)
  assert.equal(session.privateCache.size,0)
})
test('offline logout stores only detach capability and retries without bearer',async()=>{
  const {session,port,vault,calls}=fixture()
  const cap={installationId:crypto.randomUUID(),bindingVersion:4,token:'fixture'}
  vault.set('deviceBinding',JSON.stringify({...cap,extra:'omit'}))
  session.privateCache.set('A','private')
  port.send=async()=>{throw Error('offline')}
  const pending=session.logout()
  assert.equal(session.privateCache.size,0)
  assert.equal(await pending,false)
  assert.equal(calls[0],'stop')
  assert.deepEqual(JSON.parse(vault.get('pendingDetach')),cap)
  await port.auth(false)
  port.send=async(_p,m,b,h)=>{
    assert.equal(m,'DELETE')
    assert.equal(h.Authorization,undefined)
    assert.equal(JSON.parse(b).bindingVersion,4)
    return ok({ok:true})
  }
  assert.equal(await session.detach(),true)
  assert.equal(vault.get('pendingDetach'),null)
})
test('409 refetch only, no automatic replay',async()=>{
  const {session,port}=fixture()
  session.context={id:'test',revision:1}
  session.user={id:'A'}
  const methods=[]
  port.send=async(p,m)=>{
    methods.push(m)
    return m==='PATCH'?Response.json({error:{code:'CONTEXT_STALE'}},{status:409}):ok({id:'test',revision:2})
  }
  await assert.rejects(session.sync(draft),/CONTEXT_STALE/)
  assert.deepEqual(methods,['PATCH','GET'])
  assert.equal(session.context.revision,2)
})
test('vi fallback and calendar dates',()=>{
  assert.equal(t('auth.login','missing'),'Đăng nhập')
  assert.equal(t('unknown'),t('common.error'))
  assert.match(vnd(1250000),/1\.250\.000/)
  assert.equal(localDate('2027-01-01'),'01/01/2027')
  assert.match(timestamp('2027-01-01T19:00:00Z'),/2\/1\/2027|02\/01\/2027/)
})

test('Vietnam calendar cutover, partial fields, duration and numeric boundaries',()=>{
  const before=Date.parse('2090-06-24T16:59:59Z'),midnight=before+1000
  const form={checkIn:'2090-06-24',checkOut:'2090-06-25',guests:'1',budgetTotalVnd:'0'}
  assert.ok(validateDraft(form,before).criteria)
  assert.equal(validateDraft(form,midnight).errors.checkIn,'home.past')
  const valid={...form,checkIn:'2090-06-25',checkOut:'2090-06-26'}
  const check=changes=>validateDraft({...valid,...changes},midnight)
  assert.equal(check({}).criteria.budgetTotalVnd,0)
  assert.ok(check({checkIn:'2090-06-26',checkOut:'',guests:'20',budgetTotalVnd:String(Number.MAX_SAFE_INTEGER)}).criteria)
  assert.equal(check({guests:'',checkIn:'',checkOut:'',budgetTotalVnd:''}).criteria.guests,null)
  assert.equal(check({checkIn:''}).criteria.checkIn,null)
  for(const [field,value,code] of [
    ['checkIn','2091-02-30','badDate'],['checkOut','25/06/2090','badDate'],
    ['checkOut','2090-06-24','order'],['checkOut','2090-06-25','order'],
    ['checkOut','2091-06-27','duration'],['guests','0','guestRange'],['guests','21','guestRange'],
    ['budgetTotalVnd','-1','budgetRange'],['budgetTotalVnd','1.5','budgetRange'],['budgetTotalVnd',String(2**53),'budgetRange']
  ])assert.equal(check({[field]:value}).errors[field],'home.'+code)
  assert.ok(check({checkOut:'2091-06-26'}).criteria)
})
test('invalid local draft skips write and partial draft sync failure keeps verified principal',async()=>{
  const {session,port,calls}=fixture()
  assert.equal(await session.login(false,'','',null),'invalid')
  assert.deepEqual(calls.slice(1).map(c=>c.path),['me'])
  const send=port.send
  port.send=async(...args)=>{
    if(args[0]==='contexts')throw Error('network')
    return send(...args)
  }
  assert.equal(await session.login(false,'','',{...draft,guests:null}),'unsynced')
  assert.equal(session.user.id,'existing')
  assert.equal(session.context,undefined)
  port.send=send
  await session.sync({...draft,guests:null})
  assert.equal(JSON.parse(calls.at(-1).body).criteria.guests,null)
})

for(const conflict of [false,true])test('late '+(conflict?'refresh':'no-op')+' preserves newest context',async()=>{
  const {session}=fixture()
  await session.sync(draft)
  const previous={...session.context,scope:(await import('../src/core/session/session.ts')).blankScope}
  session.context=previous
  const delayed=Promise.withResolvers()
  const latest={...previous,revision:conflict?3:2,criteria:{...draft,guests:3}}
  let calls=0
  session.request=async()=>{
    if(conflict&&calls++===0)throw Error('CONTEXT_STALE')
    if(session.context===previous)return delayed.promise
    return latest
  }
  const old=session.sync(draft).catch(e=>e.message)
  await Promise.resolve()
  if(conflict)session.context={...previous,revision:2}
  session.request=async()=>latest
  await session.sync(latest.criteria)
  delayed.resolve({...previous,revision:conflict?2:1})
  await old
  assert.equal(session.context,latest)
})

for (const order of ['AB','BA']) test('concurrent PATCH '+order+' retains r2 and three guests', async()=>{
  const {session}=fixture()
  await session.sync(draft)
  const initial={...session.context,scope:(await import('../src/core/session/session.ts')).blankScope}
  session.context=initial
  const changed={...draft,guests:3}
  const replies={A:Promise.withResolvers(),B:Promise.withResolvers()}
  const calls=[]
  session.request=async(path,method,body)=>{
    calls.push([path,method,body.expectedRevision,body.criteria.guests])
    return replies[body.criteria.guests===2?'A':'B'].promise
  }
  const settle=task=>task.then(()=> 'accepted',error=>error.message)
  const tasks={A:settle(session.sync(draft)),B:settle(session.sync(changed))}
  const outcomes={}
  for(const name of order){
    replies[name].resolve(structuredClone(name==='A'?initial:{...initial,revision:2,criteria:changed}))
    outcomes[name]=await tasks[name]
  }
  assert.equal(outcomes.B,'accepted')
  assert.equal(outcomes.A,order==='AB'?'accepted':'obsolete')
  assert.equal(session.context.revision,2)
  assert.equal(session.context.criteria.guests,3)
  assert.deepEqual(calls,[2,3].map(guests=>['contexts/'+initial.id,'PATCH',1,guests]))
})
test('F01 logout purges persisted stays, legacy draft and recovery even after late write',async()=>{
  const {session,vault,port}=fixture()
  await session.identify()
  vault.set('stays.v1.A',JSON.stringify({items:[{id:'x'}]}))
  vault.set('draft.A.x','private')
  vault.set('stays.v1.B','foreign')
  await session.logout()
  assert.ok(!vault.get('stays.v1.A')&&!vault.get('draft.A.x'))
  assert.equal(vault.get('stays.v1.B'),'foreign')
})
test('F01 auth failure invalidates private state, transport preserves it',async()=>{
  const {session,vault,port}=fixture()
  await session.identify()
  vault.set('stays.v1.A','private')
  port.send=async()=>{throw TypeError('offline')}
  await assert.rejects(session.request('stays'))
  assert.equal(vault.get('stays.v1.A'),'private')
  port.send=async()=>expired()
  await assert.rejects(session.request('stays'),/expired/)
  assert.equal(session.user,undefined)
  assert.ok(!vault.get('stays.v1.A'))
})
test('F02 uncertain create survives remount, cannot be replaced, explicit replay only',async()=>{
  const {session,port,calls}=fixture()
  await session.identify()
  const mutation={key:'fixed-key-123456',body:{label:'original'},path:'stays',method:'POST'}
  port.send=async(...args)=>{calls.push(args);throw TypeError('lost ACK')}
  await assert.rejects(session.submitStay(mutation))
  const next=new Session(port)
  const saved=await next.pendingStay()
  assert.deepEqual(saved,mutation)
  await assert.rejects(next.submitStay({...mutation,key:'other'}))
  assert.equal(calls.length,2)
  port.send=async(...args)=>{calls.push(args);return ok({id:'x',revision:1})}
  await next.submitStay(saved,true)
  assert.deepEqual(calls[1].slice(0,4),calls[2].slice(0,4))
  assert.equal(await next.pendingStay(),null)
})
test('G1 explicit linked sync retains scope and independent sync starts a distinct context',async()=>{
  const {session,port}=fixture()
  await session.identify()
  session.startNew({id:'A',revision:1,label:'X',criteria:draft})
  session.context={id:'c',revision:1,criteria:draft,scope:{stayId:'A'}}
  const scopes=[]
  port.send=async(p,m,b)=>{const input=JSON.parse(b);scopes.push(input.scope.stayId);return ok({...input,id:m==='POST'?'new':'c',revision:(input.expectedRevision??0)+1})}
  await session.sync({...draft,guests:3})
  session.startNew()
  await session.sync(draft)
  assert.equal(session.context.id,'new')
  assert.deepEqual(scopes,['A',null])
})
test('F01 generation fence purges a write that finishes during logout',async()=>{
  const {session,vault,port}=fixture()
  await session.identify()
  let release,begin
  const ready=new Promise(resolve=>{begin=resolve})
  const gate=new Promise(resolve=>{release=resolve})
  port.save=async(k,v)=>{
    if(k==='draft.A.x'&&v){begin();await gate}
    vault.set(k,v)
  }
  const write=session.savePrivate('A',session.generation,'draft.A.x','late')
  await ready
  const logout=session.logout()
  release()
  await assert.rejects(write,/obsolete/)
  await logout
  assert.ok(!vault.get('draft.A.x'))
})
test('F01 account switch purges prior UID, including indexed draft outside cache',async()=>{
  const {session,vault,port}=fixture()
  await session.identify()
  await session.savePrivate('A',0,'draft.A.elsewhere','draft')
  await session.savePrivate('A',0,'recovery.A','unknown')
  port.uid=()=> 'B'
  await session.bind('B')
  assert.ok(!vault.get('draft.A.elsewhere')&&!vault.get('recovery.A'))
  assert.equal(session.user,undefined)
})
test('F01 token network failure preserves session and 403 does not',async()=>{
  const {session,vault,port}=fixture()
  await session.identify()
  vault.set('stays.v1.A','private')
  port.token=async()=>{throw Object.assign(Error('offline'),{code:'auth/network-request-failed'})}
  await assert.rejects(session.request('stays'),/network/)
  assert.ok(session.user)
  port.token=async()=> 'fixture'
  port.send=async()=>Response.json({},{status:403})
  await assert.rejects(session.request('stays'),/FORBIDDEN/)
  assert.equal(session.user,undefined)
  assert.ok(!vault.get('stays.v1.A'))
})

test('a guest who manages no hotel stays signed in when the partner list is refused',async()=>{
  const {session,port}=fixture()
  await session.identify()
  port.send=async()=>Response.json({},{status:403})
  await assert.rejects(session.request('partner/requests'),/FORBIDDEN/)
  assert.equal(session.user?.kind,'REGISTERED')
  await assert.rejects(session.request('stays'),/FORBIDDEN/)
  assert.equal(session.user,undefined)
})
test('G1 scope epoch rejects late context A even after A → B → A with equal criteria',async()=>{
  const {session,port}=fixture()
  await session.identify()
  const x={id:'X',label:'X',revision:2,criteria:draft}
  let finish
  port.send=()=>new Promise(done=>{finish=done})
  session.startNew(x)
  const old=session.sync(draft)
  while(!finish)await new Promise(resolve=>setTimeout(resolve,1))
  session.startNew({...x,id:'Y'})
  session.startNew(x)
  finish(ok({id:'first',revision:1,criteria:draft,scope:{stayId:'X'}}))
  await assert.rejects(old,/obsolete/)
  assert.equal(session.context,undefined)
  await session.clear()
  assert.equal(session.origin,undefined)
})
