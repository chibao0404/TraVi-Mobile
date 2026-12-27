import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {matches,schemas} from '../../dist/core/contract.js'
import {openDatabase} from '../../dist/core/database.js'
import {homeFeed} from '../../dist/modules/home/home.service.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'

test('a guest profile is private, versioned and shapes the first suggestions',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()+'/api/v1/profile'
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(who,body)=>{
    const r=await fetch(root,{method:body?'PUT':'GET',headers:{'content-type':'application/json',authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  for(const [who,kind] of [['a','REGISTERED'],['b','REGISTERED'],['guest','GUEST']])
    users[who]={...await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}}),expiresAt:Date.now()+3600000}
  const city=await db.location.findFirstOrThrow({where:{label:'Hội An'}})
  const input={displayName:'An Nguyễn',phone:'0901234567',cityIds:[city.id],attributes:['desk'],expectedVersion:0}
  const feed=()=>db.$transaction(tx=>homeFeed(tx,users.a.id)).then(x=>x.feed)
  await t.test('before any answer the profile is empty and suggestions are general',async()=>{
    const {status,data}=await call('a')
    assert.equal(status,200);assert(matches(schemas.Profile,data),JSON.stringify(data));assert.equal(data.version,0)
    assert.equal((await feed()).personalized,false)
  })
  await t.test('answers are stored for their owner and lead the home page',async()=>{
    const saved=await call('a',input)
    assert.equal(saved.status,200,JSON.stringify(saved))
    const {expectedVersion,...answers}=input
    assert.deepEqual(saved.data,{...answers,version:1});assert.deepEqual((await call('a')).data,saved.data)
    assert.equal((await call('b')).data.version,0)
    const {personalized,recommended}=await feed()
    assert.equal(personalized,true);assert.equal(recommended[0].location.id,city.id);assert(recommended[0].reasons.includes('LOCATION'))
  })
  await t.test('a stale or repeated save changes nothing',async()=>{
    assert.equal((await call('a',{...input,displayName:'Khác'})).error.code,'VERSION_STALE')
    assert.equal((await call('a',{...input,displayName:'Khác',expectedVersion:9})).error.code,'VERSION_STALE')
    assert.equal((await call('a')).data.displayName,'An Nguyễn')
    const next=await call('a',{...input,phone:null,cityIds:[],expectedVersion:1})
    assert.equal(next.data.version,2);assert.equal(next.data.phone,null)
  })
  await t.test('wrong answers and guests are refused without a row',async()=>{
    for(const bad of [{phone:'123'},{displayName:' '},{displayName:''},{cityIds:[randomUUID()]},{cityIds:[city.id,city.id]},{attributes:['pool']},{nightlyBudgetVnd:1000000},{guests:2},{extra:1}])
      assert.equal((await call('b',{...input,...bad})).status,400,JSON.stringify(bad))
    assert.equal((await call('guest',input)).status,403);assert.equal((await call('guest')).status,403)
    assert.equal((await call('nobody',input)).status,401)
    assert.equal(await db.guestProfile.count({where:{ownerId:{in:[users.b.id,users.guest.id]}}}),0)
  })
})
