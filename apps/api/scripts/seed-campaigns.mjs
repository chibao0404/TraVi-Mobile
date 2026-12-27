// Adds sample paid hotels to the local database. Usage: node --env-file=.env apps/api/scripts/seed-campaigns.mjs
// Stop them all with: UPDATE ad_campaign SET active=false
import assert from 'node:assert/strict'
import {openDatabase} from '../dist/core/database.js'
import {seedCampaigns} from '../dist/seed/demo-ads.js'

const url=new URL(process.env.DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
const db=openDatabase(url.href)
try{console.log('Paid hotels',await seedCampaigns(db))}finally{await db.$disconnect()}
