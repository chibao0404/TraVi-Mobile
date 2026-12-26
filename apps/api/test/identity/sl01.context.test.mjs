import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {Session,blankScope} from '../../../mobile/src/core/session/session.ts'
import {draft} from '../../../mobile/src/domain/criteria.ts'

test('SL01 HTTP + disposable PostgreSQL, fixture identity only',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1')
  assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  const users=new Map()
  for(const kind of ['GUEST','REGISTERED','REGISTERED']){
    const id=randomUUID()
    users.set(id,await db.appUser.create({data:{kind,id,firebaseUid:randomUUID()}}))
  }
  const [guest,existing,registered]=users.keys()
  t.mock.method(app.get(Identity),'verify',header=>{
    const user=users.get(header.slice(7))
    assert.ok(user)
    return user
  })
  await db.location.create({data:{id:draft.locationId,label:'Đà Lạt',latitude:11.94,longitude:108.44,timezone:'Asia/Ho_Chi_Minh'}})
  const origin=await app.getUrl()+'/api/v1/'
  const send=(path,method,body,headers)=>fetch(origin+path,{method,body,headers:{...headers,'Content-Type':'application/json'}})
  const call=(id,path,method='GET',body)=>send(path,method,JSON.stringify(body),{Authorization:'Bearer '+id})
  const criteria={...draft,guests:4,budgetTotalVnd:1800000,checkIn:'2090-06-25',checkOut:'2090-06-27'}
  const payload={criteria,scope:blankScope}
  for(const register of [false,true])await t.test('guest → '+(register?'registration':'existing')+' transfers only public criteria',async()=>{
    let uid=guest
    const session=new Session({uid:()=>uid,token:async()=>uid,stop(){},load:async()=>null,save:async()=>{},send,auth:async()=>{uid=register?registered:existing}})
    await session.sync(criteria)
    const prior=session.context.id
    await session.login(register,'', '',criteria)
    const id=session.context.id
    assert.notEqual(id,prior)
    assert.equal((await call(uid,'contexts/'+prior)).status,404)
    assert.equal((await call(guest,'contexts/'+id)).status,404)
    const row=await db.searchContext.findUniqueOrThrow({where:{id}})
    assert.equal(row.ownerId,uid)
    assert.deepEqual(row.criteria,criteria)
    assert.deepEqual(row.scope,blankScope)
    assert.equal(row.revision,1)
  })
  await t.test('T07 failed transport then one retry and stale writer',async()=>{
    let offline=false
    const session=new Session({load:async()=>null,uid:()=>existing,token:async()=>existing,stop(){},send(...a){
      if(offline)throw Error('network')
      return send(...a)
    }})
    await session.sync(criteria)
    const id=session.context.id,where={id},edit={...criteria,guests:5}
    const before=await db.searchContext.count()
    offline=true
    await assert.rejects(session.sync(edit),/network/)
    assert.equal(session.context.revision,1)
    assert.equal((await db.searchContext.findUniqueOrThrow({where})).revision,1)
    offline=false
    await session.sync(edit)
    const row=await db.searchContext.findUniqueOrThrow({where})
    assert.equal(row.revision,2)
    assert.deepEqual(row.criteria,edit)
    assert.equal(await db.searchContext.count(),before)
    assert.equal((await call(existing,'contexts/'+id,'PATCH',{...payload,source:'FORM',proposalId:null,expectedRevision:1})).status,409)
    assert.deepEqual(await db.searchContext.findUniqueOrThrow({where}),row)
  })
  await t.test('T07 lost PATCH acknowledgement refetches without double write',async()=>{
    let lose=false
    const session=new Session({load:async()=>null,uid:()=>existing,token:async()=>existing,stop(){},async send(...args){
      const response=await send(...args)
      if(lose&&args[1]==='PATCH'){
        lose=false
        await response.arrayBuffer()
        throw Error('network')
      }
      return response
    }})
    await session.sync(criteria)
    const where={id:session.context.id},changed={...criteria,guests:6}
    lose=true
    await assert.rejects(session.sync(changed),/network/)
    assert.equal(session.context.revision,1)
    const row=await db.searchContext.findUniqueOrThrow({where})
    assert.equal(row.revision,2)
    await assert.rejects(session.sync(changed),/CONTEXT_STALE/)
    assert.equal(session.context.revision,2)
    assert.deepEqual(session.context.criteria,changed)
    assert.deepEqual(await db.searchContext.findUniqueOrThrow({where}),row)
  })
  await t.test('Vietnam midnight, invalid creates and patches leave storage unchanged',async()=>{
    const clock=t.mock.method(Date,'now',()=>Date.parse('2090-06-24T16:59:59Z'))
    const post=changes=>call(existing,'contexts','POST',{...payload,criteria:{...criteria,...changes}})
    const old=await post({checkIn:'2090-06-24'})
    assert.equal(old.status,201)
    const path='contexts/'+(await old.json()).data.id
    clock.mock.mockImplementation(()=>Date.parse('2090-06-24T17:00:00Z'))
    const get=async()=> (await (await call(existing,path)).json()).data
    const initial=await get()
    assert.equal(initial.criteria.checkIn,'2090-06-24')
    assert.equal(initial.revision,1)
    for(const changes of [{},{checkIn:'2090-06-26'},{checkOut:null},{checkIn:null,guests:null},{guests:1,budgetTotalVnd:0},{guests:20,budgetTotalVnd:Number.MAX_SAFE_INTEGER},{checkIn:null,checkOut:null}])
      assert.equal((await post(changes)).status,201)
    const count=await db.searchContext.count()
    for(const changes of [{checkIn:'2090-06-24'},{checkOut:'2090-06-25'},{checkOut:'2090-06-24'},{checkIn:'2091-02-30'},{checkIn:'25/06/2090'},{guests:0},{guests:21},{budgetTotalVnd:-1},{budgetTotalVnd:2**53},{checkOut:'2092-06-27'}]){
      const patch={...payload,criteria:{...criteria,...changes},source:'FORM',expectedRevision:1,proposalId:null}
      for(const response of [await post(changes),await call(existing,path,'PATCH',patch)]){
        assert.equal(response.status,400,JSON.stringify(changes))
        assert.equal((await response.json()).error.code,'INVALID_INPUT')
      }
      assert.deepEqual(await get(),initial)
      assert.equal(await db.searchContext.count(),count)
    }
  })
})
