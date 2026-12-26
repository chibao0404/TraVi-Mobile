import test from 'node:test'
import assert from 'node:assert/strict'
import {RequestGate,identity,path,belongs,timeline,condition} from '../src/domain/weather.ts'
const x={kind:'stay',id:'X',locationId:'A',version:1,checkIn:'2026-12-20',checkOut:'2026-12-22'}
test('S20 source and scope isolate ABA, date, destination and authentication',()=>{
 const key=identity(x,1,'A')
 for(const delta of [{kind:'booking'},{id:'Y'},{version:2},{checkOut:null},{locationId:'B'},{contextId:'ctx'}])
   assert.notEqual(identity({...x,...delta},1,'A'),key)
 for(const args of [[1,'B'],[2,'A'],[1,'A','OPEN_METEO']])assert.notEqual(identity(x,...args),key)
 const g=new RequestGate(),one=g.issue(key),two=g.issue('Y'),three=g.issue(key)
 assert.ok(!one(key)&&!two('Y')&&three(key)&&!three('Y'))
 g.cancel();assert.ok(!three(key))
})
test('S20 only search echoes context revision. Never use booking version',()=>{
 assert.ok(!path({...x,kind:'booking'}).includes('Revision'))
 const room={...x,kind:'room',contextId:'q'}
 assert.match(path(room),/contextRevision=1/)
 const f={...x,contextRevision:1}
 assert.ok(belongs(room,f))
 for(const d of [{locationId:'B'},{checkIn:null},{contextRevision:2}])assert.ok(!belongs(room,{...f,...d}))
 assert.deepEqual(timeline({days:[{date:'a'},{date:'c'}],missingDates:['b']}).map(row=>row.date),['a','b','c'])
 assert.equal(condition(null),'');assert.equal(condition(0),'Trời quang')
})
