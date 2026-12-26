import assert from 'node:assert/strict'
import {openDatabase} from './dist/app.js'
import {seedDemoPlaces} from './dist/demo-places.js'
const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.pathname,'/ie307_sl00_test')
const db=openDatabase(url.href)
try{
  assert.ok(await db.location.count(),'Run seed-demo.mjs first')
  console.log('Demo places',await seedDemoPlaces(db))
}finally{await db.$disconnect()}
