import test from 'node:test'
import assert from 'node:assert/strict'
import {authorize} from '../../dist/modules/assistant/intent/intent.js'
import {intentSchema} from '../../dist/modules/assistant/intent/intent-contract.js'
import {valid} from '../../dist/modules/assistant/model/json-schema.js'
import {demoBody} from '../../dist/evaluation/ai-demo.js'
const ctx={guests:2,checkIn:'2026-12-28',checkOut:'2026-12-30',budgetTotalVnd:3000000,preferences:[]}
const plan={version:'intent-v4',intent:'SEARCH',secondary:'NONE',uncertain:false,fields:[]}
const field=(key,raw,value=0,tag='SET')=>({key,raw,value,tag})
const decide=(text,fields,extra={},criteria=ctx,bound=[],source='NONE')=>authorize({...plan,fields,...extra},text,criteria,undefined,bound,'2026-12-24',true,source)
const budget=(raw,tag='EXACT',value=1500000)=>field('VND',raw,value,tag)
const unit=field('UNIT','mỗi đêm',0,'NIGHT')
const desk=field('SOFT','bàn làm việc',0,'DESK')
const stop=r=>assert.ok(!r.policy.tool&&!r.slots&&!r.policy.change)
for(const [text,fields] of [
 ['Tìm phòng cho hai vợ chồng mình theo ngân sách hiện tại.',[field('GUESTS','hai vợ chồng',2),field('VND','ngân sách hiện tại',0,'KEEP')]],
 ['Tìm phòng cho 2 người lớn.',[field('GUESTS','2 người lớn',2)]],
 ['Một đôi cần chỗ nghỉ',[field('GUESTS','Một đôi',2)]],
 ['Mình từ Hà Nội đến Đà Lạt, tìm phòng giúp mình.',[field('ORIGIN','Hà Nội'),field('DESTINATION','Đà Lạt',0,'DALAT')]]
])test('typed reuse '+text,()=>assert.equal(decide(text,fields).policy.tool,'search_rooms'))
for(const [text,amount] of [
 ['Mình thích phòng có bàn làm việc, ngân sách một triệu rưỡi mỗi đêm.','một triệu rưỡi'],
 ['Ngân sách một triệu năm trăm nghìn mỗi đêm, ưu tiên bàn làm việc.','một triệu năm trăm nghìn'],
 ['Bàn viết nhé, một củ rưỡi mỗi đêm','một củ rưỡi']
])test('typed preference '+text,()=>{
 const r=decide(text,[budget(amount),unit,text.startsWith('Bàn')?{...desk,raw:'Bàn viết'}:desk])
 assert.equal(r.slots.amount,1500000);assert.equal(r.slots.unit,'NIGHT')
 assert.deepEqual(r.slots.preferences,['desk']);assert.ok(!r.policy.tool&&!r.policy.change)
})
test('grouped VND and identical whole stay are not edits',()=>{
 const text='Ngân sách 1.500.000 đồng mỗi đêm.'
 const f=[budget('1.500.000 đồng'),unit]
 const r=decide(text,f,{intent:'REFINE'})
 assert.equal(r.policy.status,'ANSWER');stop(r)
 const changed=decide(text,f,{intent:'REFINE'},{...ctx,budgetTotalVnd:1000000})
 assert.deepEqual(changed.policy.change,{budgetTotalVnd:3000000})
 stop(decide(text,[budget('1.500.000 đồng','EXACT',15),unit]))
})
test('strict bounds never become an inclusive budget',()=>{
 for(const [word,tag] of [['hơn','GT'],['dưới','LT']]){
   const text='Ngân sách '+word+' một triệu mỗi đêm.'
   stop(decide(text,[budget(word+' một triệu',tag,1000000),unit]))
   stop(decide(text,[budget('một triệu','EXACT',1000000),unit]))
 }
 const approx=decide('khoảng một triệu mỗi đêm',[budget('khoảng một triệu','APPROX',1000000),unit])
 assert.equal(approx.slots.amount,1000000);assert.equal(approx.policy.status,'NEEDS_INPUT')
})
test('typed alias must be bound, never trust IDs or mismatched names',()=>{
 const rooms=[{id:'a',name:'Phòng A'},{id:'b',name:'Phòng B'}]
 const text='So sánh hai phòng ở trên.'
 const f=field('REF','hai phòng ở trên',0,'PREVIOUS')
 const compare={intent:'COMPARE'}
 assert.deepEqual(decide(text,[f],compare,ctx,rooms,'PREVIOUS').pair,['a','b'])
 stop(decide(text,[f],compare,ctx,rooms,'NONE'))
 stop(decide(text,[f],compare,ctx,[...rooms,{id:'c',name:'Phòng C'}],'PREVIOUS'))
 stop(decide(text,[{...f,value:9}],compare,ctx,rooms,'PREVIOUS'))
 stop(decide('Xem Phòng B',[field('REF','Phòng B',1,'CURRENT')],{intent:'ROOM_DETAILS'},ctx,rooms,'CURRENT'))
})
test('bad schema, omission, wrong units, wrong destination and hidden writes',()=>{
 for(const item of [{key:'GUESTS',raw:'2'},field('GUESTS','2','2'),field('GUESTS','2',2.5),{...desk,id:'invented'}])
   assert.equal(valid(intentSchema,{...plan,fields:[item]}),false)
 for(const [text,fields] of [
  ['Tìm cho 4 người',[field('GUESTS','4 người',2)]],['Tìm cho 4 người',[]],
  ['Cần phòng',[field('GUESTS','',2)]],['Cần phòng',[field('GUESTS','phòng',21)]],
  ['Ngân sách 1.500.000 đồng mỗi đêm',[budget('1.500.000 đồng'),{...unit,tag:'TOTAL'}]],
  ['Ngân sách 100 USD',[field('CURRENCY','USD',0,'OTHER')]],
  ['Từ Đà Lạt đến Hà Nội',[field('ORIGIN','Đà Lạt'),field('DESTINATION','Hà Nội',0,'DALAT')]],
  ['Tìm ở Huế',[field('ORIGIN','Huế')]],['Muốn hồ bơi',[field('HARD','hồ bơi',0,'OTHER')]],
  ['Đi 31/02/2027',[field('ARRIVAL','31/02/2027',20270231)]],
  ['Đi 28/12/2026',[field('ARRIVAL','28/12/2026',20261229)]],
  ['Không tìm nữa',[field('DENY','Không tìm',0,'SEARCH')]]
 ])stop(decide(text,fields))
})
test('wire and canonical use the same closed typed schema',()=>{
 const request=demoBody('planner',{version:'plan-context-v3',scope:'N',criteria:ctx,text:'Tìm chỗ nghỉ',aliases:[],parent:null,recent:[]})
 assert.deepEqual(request.response_format.json_schema.schema,intentSchema)
 assert.ok(Buffer.byteLength(JSON.stringify(request))+512<=4096)
})
test('numeric evidence cannot cross field types or assert unrelated values',()=>{
 for(const [text,fields] of [
  ['Tìm cho 4 người',[budget('4','EXACT',4)]],
  ['Tìm chỗ cho 4 người',[field('GUESTS','4 người',2)]],
  ['Ngân sách 2 triệu',[budget('2 triệu','EXACT',200000)]],
  ['Ngân sách một triệu rưỡi mỗi đêm',[budget('một triệu rưỡi','EXACT',9000000),unit]],
  ['Giá 2 triệu mỗi đêm',[budget('2 triệu','EXACT',2000000),{...unit,raw:'mỗi đêm',tag:'TOTAL'}]],
  ['Tìm trong khoảng 2 triệu',[budget('2 triệu','EXACT',2000000),field('GUESTS','2',2)]],
  ['Cần bàn làm việc',[field('SOFT','bàn làm việc',0,'WIFI')]],
  ['Ngân sách 1 triệu mỗi đêm',[budget('1 triệu','EXACT',1000000)]],
  ['Ngày 2026-12-28',[field('ARRIVAL','2026-12-28',20261229)]],
  ['Có phòng không?',[budget('phòng','EXACT',3000000)]],
  ['Tìm phòng ở Hải Phòng',[field('DESTINATION','Hải Phòng',0,'DALAT')]]
 ])assert.ok(!decide(text,fields).policy.tool&&!decide(text,fields).slots,text)
})
test('no one-sided references, missing or reused evidence on current pair',()=>{
 const rooms=[{id:'a',name:'Phòng A'},{id:'b',name:'Phòng B'}]
 const text='So sánh Phòng A và Phòng B'
 const compare={intent:'COMPARE'}
 const first=field('REF','Phòng A',1,'CURRENT')
 const second=field('SECOND','Phòng B',2,'CURRENT')
 const run=fields=>decide(text,fields,compare,ctx,rooms,'CURRENT')
 assert.deepEqual(run([first,second]).pair,['a','b'])
 stop(run([first]));stop(run([first,{...second,value:1}]))
 stop(run([first,{...second,tag:'PREVIOUS'}]));stop(run([{...first,value:0}]))
})
test('previous slots can be corrected back to the actual context',()=>{
 const parent={guests:4,amount:9000000,unit:'TOTAL',until:new Date(Date.now()+60000).toISOString()}
 const r=authorize({...plan,intent:'REFINE',fields:[field('GUESTS','2 người',2),field('VND','giữ mức cũ',0,'KEEP')]},
   '2 người giữ mức cũ',ctx,parent,[],'2026-12-24',true)
 assert.ok(!r.slots&&!r.policy.change)
})
test('typed date and nightly ceiling reviewed without editing the context',()=>{
 const f=[field('ARRIVAL','28/12/2026',20261228),field('DEPARTURE','31/12/2026',20261231),budget('1.500.000 đồng'),unit]
 const r=decide('28/12/2026 đến 31/12/2026, 1.500.000 đồng mỗi đêm',f)
 assert.equal(r.slots.departure,'2026-12-31')
 assert.equal(r.slots.amount,1500000)
 assert.equal(ctx.checkOut,'2026-12-30')
 assert.ok(!r.policy.tool&&!r.policy.change)
})
test('extra attributes cannot leave through the binding metadata',()=>{
 const request={version:'plan-context-v3',scope:'N',criteria:ctx,text:'So sánh',aliases:[{alias:'r1',label:'Phòng A'}]}
 for(const binding of [{private:'history'},'not-an-enum',123])assert.throws(()=>demoBody('planner',{...request,binding}))
 assert.throws(()=>demoBody('planner',{...request,binding:'PREVIOUS',aliases:[{alias:'r1',label:'Phòng A',roomId:'hidden'}]}))
})
test('evidence cannot reassign a literal or manufacture a second option',()=>{
 for(const [text,f] of [
   ['Chỗ ở cho 2 người',[budget('2 người','EXACT',2)]],
   ['Đặt cho 2 người',[field('GUESTS','2 người',2,'DESK')]],
   ['Lưu trú 1 triệu mỗi đêm',[budget('1 triệu','EXACT',1000000),field('UNIT','Lưu trú',0,'NIGHT')]],
   ['2 người, 3 người',[field('GUESTS','2 người',2),field('GUESTS','3 người',3)]],
   ['Tìm phòng 3 triệu',[field('VND','3 triệu',0,'KEEP')]],
   ['2 người, 1 triệu',[field('GUESTS','2 người',2),field('LIMIT','1 triệu',1)]]
 ])stop(decide(text,f))
})
test('a different preference phrasing still needs review and never changes mandatory filters',()=>{
 const r=decide('Mong có mạng không dây',[field('SOFT','mạng không dây',0,'WIFI')])
 assert.deepEqual(r.slots?.preferences,['wifi']);assert.equal(r.policy.status,'NEEDS_INPUT')
 stop(decide('Chỉ nhận nơi có mạng',[field('HARD','mạng',0,'WIFI')]))
})
