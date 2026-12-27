// Replaces the hotels of the local database with a folder that has hotels.json, images/ and distances.json (see measure-hotels.mjs).
// Usage: node apps/api/scripts/import-hotels.mjs <folder>. Back up the database first.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {cp,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openDatabase} from '../dist/core/database.js'
import {seedCampaigns} from '../dist/seed/demo-ads.js'
import {seedFlashSales} from '../dist/seed/demo-sales.js'
import {importHotels} from '../dist/seed/hotel-import.js'

const url=new URL(process.env.DATABASE_URL),folder=process.argv[2],store=fileURLToPath(new URL('../../../data/hotels/',import.meta.url))
assert.equal(url.hostname,'127.0.0.1')
const read=async name=>JSON.parse(await readFile(join(folder,name),'utf8'))
const list=await read('hotels.json'),distances=await read('distances.json')
await cp(join(folder,'images'),join(store,'images'),{recursive:true})
for(const p of list.flatMap(h=>[...h.pictures,...h.rooms.flatMap(r=>r.pictures)])){
  assert.match(p.file,/^images\/\d+\/(hotel|room-\d+)\/\d+\.webp$/)
  assert.equal(createHash('sha256').update(await readFile(join(store,p.file))).digest('hex'),p.sha256,p.file)
}
const db=openDatabase(url.href)
try{
  const {result,hotels}=await importHotels(db,list,distances,'2027-11-30')
  console.log('Hotels',result)
  console.log('Flash sales',await seedFlashSales(db,30,hotels,8))
  console.log('Paid hotels',await seedCampaigns(db))
}finally{await db.$disconnect()}
