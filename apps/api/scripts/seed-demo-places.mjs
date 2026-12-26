import assert from 'node:assert/strict'
import {openDatabase} from '../dist/core/database.js'
import {seedDemoPlaces} from '../dist/seed/demo-places.js'
import {seedCityGuides} from '../dist/seed/demo-guides.js'
import {seedDemoDetail} from '../dist/seed/demo-detail.js'
import {seedFlashSales} from '../dist/seed/demo-sales.js'
const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.pathname,'/ie307_sl00_test')
const db=openDatabase(url.href)
try{
  assert.ok(await db.location.count(),'Run seed-demo.mjs first')
  console.log('Demo places',await seedDemoPlaces(db))
  console.log('City guides',await seedCityGuides(db))
  console.log('Demo detail',await seedDemoDetail(db))
  console.log('Flash sales',await seedFlashSales(db))
}finally{await db.$disconnect()}
