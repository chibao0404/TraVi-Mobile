import {createRequire} from 'node:module'

const seed=createRequire(import.meta.url)('../../../../../../packages/test-fixtures/data/Seed_Data.json')
/** The only destination of the recorded action_v1 journeys. Real chats read the database. */
export function fixtureLocation(){return seed.idMap['DL-DEMO']}
