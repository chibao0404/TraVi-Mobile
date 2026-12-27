// Closing the app drops every module. Only the encrypted store and the server keep anything.
const mockVault=new Map<string,string>(),mockServer=new Map<string,any>()
let mockUid:string|undefined='A',mockOnline=true
jest.mock('../src/core/session/native',()=>{
  const {Session}=jest.requireActual('../src/core/session/session')
  const reply=(status:number,data:any)=>({status,ok:status<300,json:async()=>status<300?{data,requestId:'r'}:{error:{code:data}}})
  let n=0
  return {session:new Session({uid:()=>mockUid,token:async()=>'t',stop(){},signOut:async()=>{mockUid=undefined},auth:async()=>{},anonymous:async()=>{mockUid='G'},
    load:async(k:string)=>mockVault.get(k)??null,save:async(k:string,v:string|null)=>{if(v===null)mockVault.delete(k);else mockVault.set(k,v)},
    send:async(path:string,method:string,body?:string)=>{
      if(!mockOnline)throw Error('network')
      if(path==='me')return reply(200,{id:'user-'+mockUid,kind:'REGISTERED',email:null})
      const id=path.split('/')[1],data=body?JSON.parse(body):undefined
      if(method==='POST'){const row={id:'c'+ ++n+'-'+mockServer.size,revision:1,criteria:data.criteria,scope:data.scope,expiresAt:new Date(Date.now()+86400000).toISOString()};mockServer.set(row.id,row);return reply(200,row)}
      const old=mockServer.get(id)
      if(!old)return reply(404,'NOT_FOUND')
      if(method==='PATCH'){const row={...old,criteria:data.criteria,revision:old.revision+1};mockServer.set(id,row);return reply(200,row)}
      return reply(200,old)
    }})}
})
type App={session:any,store:any,search:any,memory:typeof import('../src/data/search-memory'),chat:typeof import('../src/features/assistant/sync-context'),validateDraft:any}
/** A fresh start of the app on the same phone. */
async function open():Promise<App>{
  jest.resetModules()
  const app={session:require('../src/core/session/native').session,store:require('../src/data/store').store,search:require('../src/data/slices').search,
    memory:require('../src/data/search-memory'),chat:require('../src/features/assistant/sync-context'),validateDraft:require('../src/domain/criteria').validateDraft}
  await app.session.bind(mockUid)
  await app.memory.recallForm()
  if(mockOnline){await app.session.identify();await app.memory.recallContext()}
  return app
}
const day=(n:number)=>new Date(Date.now()+n*86400000).toISOString().slice(0,10)
const wanted=()=>({checkIn:day(20),checkOut:day(22),guests:'3',budgetTotalVnd:'5000000',locationId:'139b691a-1e30-5734-83cf-32e30503cf14',label:'Đà Lạt',filters:{mandatory:['desk'],preferences:[],sort:'PRICE_ASC',rooms:2}})
const form=(app:App)=>app.store.getState().search.localDraft
async function look(app:App,value:any=wanted()){
  app.store.dispatch(app.search.actions.edit(value))
  await app.session.sync(app.validateDraft(value).criteria)
  app.store.dispatch(app.search.actions.sync({context:app.session.context,status:'ready'}))
}
beforeEach(()=>{mockVault.clear();mockServer.clear();mockUid='A';mockOnline=true})

test('the same needs and the same conversation are back after the app was closed',async()=>{
  const app=await open();await look(app);const {id,criteria}=app.session.context;await app.memory.keepSearch()
  const again=await open()
  expect(form(again)).toEqual(wanted());expect(again.session.context).toMatchObject({id,criteria});expect(again.store.getState().search.syncStatus).toBe('ready')
})
test('a change is written by itself, also when it was not searched yet',async()=>{
  const app=await open();app.store.dispatch(app.search.actions.edit(wanted()))
  await new Promise(done=>setTimeout(done,400))
  expect(form(await open())).toEqual(wanted())
})
test('without a connection the form is back at once, and the conversation follows later',async()=>{
  const app=await open();await look(app);const {id}=app.session.context;await app.memory.keepSearch()
  mockOnline=false
  const again=await open()
  expect(form(again)).toEqual(wanted());expect(again.session.context).toBeUndefined()
  // Saving now must not lose which conversation it was.
  await again.memory.keepSearch();mockOnline=true
  await again.session.identify();await again.memory.recallContext()
  expect(again.session.context.id).toBe(id)
})
test('after the server closed the conversation the needs stay, without dates that have passed',async()=>{
  const app=await open();await look(app);await app.memory.keepSearch();mockServer.clear()
  const again=await open();expect(form(again)).toEqual(wanted());expect(again.session.context).toBeUndefined()
  const key='draft.A.search',saved=JSON.parse(mockVault.get(key)!);saved.form={...saved.form,checkIn:day(-5),checkOut:day(-3)};mockVault.set(key,JSON.stringify(saved))
  expect(form(await open())).toEqual({...wanted(),checkIn:'',checkOut:''})
})
test('a change the server accepted just before the app closed wins',async()=>{
  const app=await open();await look(app);await app.memory.keepSearch()
  const row=mockServer.get(app.session.context.id);mockServer.set(row.id,{...row,revision:2,criteria:{...row.criteria,guests:4}})
  const again=await open();expect(form(again).guests).toBe('4');expect(again.session.context.revision).toBe(2)
})
test('closing while an older hotel is open brings back the needs of the conversation',async()=>{
  const app=await open();await look(app);const ctx=app.session.context
  await app.chat.borrowNeeds(ctx,{...ctx.criteria,guests:1},()=>true);expect(form(app).guests).toBe('1');await app.memory.keepSearch()
  const again=await open();expect(form(again).guests).toBe('3')
  await again.chat.returnNeeds(again.session.context,()=>true);expect(again.session.context.criteria.guests).toBe(3)
})
test('logout removes it, and another account never sees it',async()=>{
  const app=await open();await look(app);await app.memory.keepSearch()
  mockUid='B';expect(form(await open()).checkIn).toBe('')
  mockUid='A';const mine=await open();await look(mine);await mine.memory.keepSearch()
  mine.store.dispatch(mine.search.actions.reset());await mine.session.logout();await new Promise(done=>setTimeout(done,400))
  expect([...mockVault.keys()].filter(k=>k.includes('search'))).toEqual([])
  expect(JSON.stringify([...mockVault])).not.toContain('Đà Lạt')
})
test('a search inside a saved stay does not replace the own search',async()=>{
  const app=await open();await look(app);await app.memory.keepSearch()
  app.session.startNew({id:'stay',revision:1,label:'Kỳ',criteria:app.validateDraft(wanted()).criteria})
  app.store.dispatch(app.search.actions.edit({...wanted(),guests:'1'}));await app.memory.keepSearch()
  expect(form(await open()).guests).toBe('3')
})
test('damaged data is ignored',async()=>{
  for(const raw of ['{','{"form":{}}','null']){mockVault.set('draft.A.search',raw);expect(form(await open()).guests).toBe('2')}
})
