import assert from 'node:assert/strict'
import {openDatabase} from '../dist/core/database.js'
import {seedCatalog} from '../dist/seed/catalog-seed.js'
const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.pathname,'/ie307_sl00_test')
const db=openDatabase(url.href)
try{
  const manifest=await seedCatalog(db)
  console.log('Catalog fixture',manifest)
}finally{await db.$disconnect()}
