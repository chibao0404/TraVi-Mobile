// Explicit single-request compatibility check. Never imported by the API or test runner.
import assert from 'node:assert/strict'
import {openDatabase} from '../../dist/core/database.js'
import {WeatherService} from '../../dist/modules/weather/weather.service.js'
import {smokeAdapter} from '../../dist/modules/weather/weather.adapters.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {draft} from '../../../mobile/src/domain/criteria.ts'
const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.pathname,'/ie307_sl00_test')
const db=openDatabase(url.href)
let calls=0
const send=globalThis.fetch
try{
  const {checkIn,checkOut}=await seedCatalog(db)
  globalThis.fetch=(url,options)=>{
    assert.equal(++calls,1)
    console.log('forecast GET',url)
    return send(url,options).then(r=>{console.log('HTTP',r.status);return r},e=>{console.log('transport',e.cause?.code??e.name);throw e})
  }
  const service=new WeatherService(db,smokeAdapter())
  const q={locationId:draft.locationId,checkIn,checkOut}
  const first=await service.get(q)
  console.log(JSON.stringify(first))
  assert.ok(first.fetchedAt)
  assert.equal(first.sourceTime,null)
  assert.deepEqual(await service.get(q),first)
  assert.equal(calls,1)
  console.log('cache hit, source Open-Meteo https://open-meteo.com/ CC BY 4.0')
}finally{
  globalThis.fetch=send
  process.env.WEATHER_LIVE_ENABLED='false'
  console.log('requests',calls,'flag',process.env.WEATHER_LIVE_ENABLED)
  await db.$disconnect()
}
