// Run after editing room_pricing or holiday. Rebuilds the next 90 nights in rate_day.
import assert from 'node:assert/strict'
import {openDatabase} from '../dist/core/database.js'
import {applyPrices} from '../dist/modules/pricing/pricing.service.js'
const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.pathname,'/ie307_sl00_test')
const db=openDatabase(url.href)
try{console.log('Nights changed',await applyPrices(db,90))}finally{await db.$disconnect()}
