import {demoBody} from '../../dist/evaluation/ai-demo.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {authorize,guardDecision} from '../../dist/modules/assistant/intent/intent.js'
const criteria={guests:2,checkIn:'2026-12-28',checkOut:'2026-12-30',budgetTotalVnd:3000000,preferences:[]}
// Explicit mock values. This fixture never derives a proposal from the utterance.
const mock=(key,raw,value=0,tag='SET')=>({key,raw,value,tag})
const facts=({GUESTS,AMOUNT,UNIT,SOFT,LIMIT,DESTINATION,KEEP,REF,DENY})=>[
 GUESTS&&mock('GUESTS',GUESTS[0],GUESTS[1]),
 AMOUNT&&mock('VND',AMOUNT[0],AMOUNT[1],AMOUNT[2]??'EXACT'),
 UNIT&&mock('UNIT',UNIT[0],0,UNIT[1]),
 SOFT&&mock('SOFT',SOFT,0,'DESK'),
 LIMIT&&mock('LIMIT',LIMIT,2),
 DESTINATION&&mock('DESTINATION',DESTINATION,0,'DALAT'),
 KEEP&&mock('VND',KEEP,0,'KEEP'),
 REF&&mock('REF',REF,0,'PREVIOUS'),
 DENY&&mock('DENY',DENY,0,'BOOK')
].filter(Boolean)
const decide=(text,raw={},intent='SEARCH',c=criteria,extra={})=>authorize({
 version:'intent-v4',intent,secondary:'NONE',uncertain:false,
 fields:facts(raw),...extra
},text,c,undefined,[{id:'a',name:'Phòng A'},{id:'b',name:'Phòng B'}],'2026-12-24',true,'PREVIOUS')
for(const [text,fields] of [
 ['Hai đứa mình muốn kiếm chỗ nghỉ ở Đà Lạt, tầm giá đang chọn còn phòng nào ổn không?',{GUESTS:['Hai đứa mình',2],DESTINATION:'Đà Lạt'}],
 ['Hai đứa mình cần chỗ nghỉ theo ngân sách hiện tại',{}],
 ['Tìm cho hai người theo ngân sách đã chọn',{GUESTS:['hai người',2]}],
 ['Tìm chỗ ở Đà Lạt cho hai đứa mình',{DESTINATION:'ở Đà Lạt',GUESTS:['hai đứa',2]}]
])test('reuse '+text,()=>{
 const r=decide(text,fields)
 assert.equal(r.policy.tool,'search_rooms');assert.equal(r.slots,undefined)
})
test('context gaps are specific',()=>{
 assert.match(decide('Tìm theo tầm giá đang chọn',{KEEP:'tầm giá đang chọn'},'SEARCH',{...criteria,budgetTotalVnd:null}).policy.summary,/ngân sách.*bao nhiêu/i)
 assert.equal(decide('Tìm cho hai đứa mình',{GUESTS:['hai đứa mình',2]},'SEARCH',{...criteria,checkOut:null}).slots.needsDates,true)
 assert.match(decide('Tìm phòng',{},'SEARCH',{...criteria,guests:null}).policy.summary,/bao nhiêu khách/)
})
for(const intent of ['SEARCH','REFINE'])for(const [amount,unit,soft] of [
 ['một triệu rưỡi','mỗi đêm','bàn làm việc'],['1,5 triệu','/đêm','phòng có bàn làm việc'],['1 triệu 5','một đêm','bàn làm việc']
])test(intent+' combined '+amount,()=>{
 const r=decide('Ưu tiên phòng có bàn làm việc, ngân sách khoảng '+amount+' '+unit+'.',{SOFT:soft,AMOUNT:[amount,1500000,'APPROX'],UNIT:[unit,'NIGHT']},intent)
 assert.equal(r.policy.status,'NEEDS_INPUT');assert.ok(!r.policy.tool&&!r.policy.change)
 assert.equal(r.slots?.amount,1500000);assert.equal(r.slots.unit,'NIGHT');assert.deepEqual(r.slots.preferences,['desk'])
})
for(const text of ['Đừng đặt phòng nhé, chỉ so sánh hai phòng vừa rồi thôi.', 'So sánh hai phòng trước đó','Chỉ so sánh 2 phòng này']){
 test('count '+text,()=>{
   const r=decide(text,{REF:text.includes('hai')?'hai phòng':'2 phòng'},'COMPARE')
   assert.equal(r.policy.tool,'search_rooms');assert.equal(guardDecision(r.policy,undefined,{},text,true),undefined)
   assert.equal(decide(text,{},'BOOKING_PREVIEW').policy.tool,undefined)
 })
}
test('do not infer edits from ambiguous or unsupported text',()=>{
 for(const [text,f] of [
 ['Tìm phòng tại Hải Phòng',{}],['So sánh hai phòng ở Hai Phong',{}],['Tìm phòng Hải Phòng',{}],
 ['Ba đứa mình cần chỗ nghỉ',{GUESTS:['Ba đứa mình',0]}],['Ưu tiên bàn làm việc, một triệu mỗi đêm',{AMOUNT:['một triệu',1000000],UNIT:['mỗi đêm','NIGHT']}],
 ['Ngân sách mười một triệu',{AMOUNT:['một triệu',1000000]}],['Hai triệu rưỡi',{AMOUNT:['Hai triệu',2000000]}],
 ['Ngân sách âm một triệu',{AMOUNT:['một triệu',1000000]}],['Giá 2 triệu mỗi đêm',{AMOUNT:['2 triệu',2000000],UNIT:['toàn kỳ','TOTAL']}],
 ['Tìm theo ngân sách đã chọn, 3 triệu',{}],['Tìm cho hai đứa trẻ',{GUESTS:['hai đứa',2]}]
 ]){
   const r=decide(text,f);assert.equal(r.policy.tool,undefined,text);assert.equal(r.slots,undefined,text);assert.equal(r.policy.change,undefined,text)
 }
})
test('verbatim spans with modifiers keep the same currency, period and preference',()=>{
 const r=decide('Ưu tiên phòng có bàn làm việc, khoảng một triệu rưỡi mỗi đêm',{
   SOFT:'Ưu tiên phòng có bàn làm việc',AMOUNT:['khoảng một triệu rưỡi',1500000],UNIT:['mỗi đêm','NIGHT']})
 assert.equal(r.slots?.amount,1500000);assert.equal(r.slots.unit,'NIGHT')
 assert.deepEqual(r.slots.preferences,['desk'])
})
test('unaccented room counts need an unambiguous count cue',()=>{
 const text='Chi so sanh hai phong vua roi'
 const r=decide(text,{REF:'hai phong'},'COMPARE')
 assert.equal(r.policy.tool,'search_rooms')
 assert.equal(guardDecision(r.policy,undefined,{},text,true),undefined)
 for(const city of ['Hải Phòng','Hai Phong']){
   const bad=decide('So sánh hai phòng ở '+city,{},'COMPARE')
   assert.match(bad.policy.summary,/Đà Lạt/)
 }
})
test('negation stays scoped to booking',()=>{
 for(const text of ['Không muốn đặt, chỉ so sánh hai phòng đó','Không cần đặt phòng, so sánh hai phòng trước']){
   assert.equal(decide(text,{REF:'hai phòng',DENY:'đặt'},'COMPARE').policy.tool,'search_rooms')
   assert.equal(decide(text,{},'BOOKING_PREVIEW').policy.tool,undefined)
 }
 assert.equal(decide('Đừng so sánh hai phòng trước',{},'COMPARE').policy.tool,undefined)
})
test('uncertainty cannot grant retrieval or edits',()=>{
 for(const [text,question] of [
   ['Tìm theo ngân sách đang chọn',/ngân sách đang chọn/],
   ['So sánh hai phòng vừa rồi',/hai phòng nào/],
   ['Cần bàn làm việc, một triệu rưỡi mỗi đêm',/mỗi đêm/]
 ]){
   const r=decide(text,text.startsWith('Tìm')?{KEEP:'ngân sách đang chọn'}:text.startsWith('Cần')?{UNIT:['mỗi đêm','NIGHT']}:{},text.startsWith('So')?'COMPARE':'SEARCH',criteria,{uncertain:true})
   assert.match(r.policy.summary,question);assert.ok(!r.policy.tool&&!r.policy.change&&!r.slots)
 }
})
test('no partial parsing of adjacent amounts, modifiers or negatives',()=>{
 for(const [text,AMOUNT] of [
   ['Hai mươi ba triệu','ba triệu'],['Một triệu rưỡi hoặc hai triệu','Một triệu rưỡi'],
   ['Một triệu hai trăm nghìn','Một triệu'],['Tầm triệu','Tầm triệu'],['Không triệu','Không triệu'],
   ['Ưu tiên bàn làm việc, dưới một triệu mỗi đêm','một triệu']
 ]){
   const r=decide(text,{AMOUNT:[AMOUNT,1000000]})
   assert.ok(!r.policy.tool&&!r.slots&&!r.policy.change,text)
 }
})
test('a new group size, ambiguous amount or a conflicting preference stays gated',()=>{
 const text='Ba đứa mình muốn tìm chỗ nghỉ'
 const r=decide(text,{GUESTS:['Ba đứa mình',3]})
 assert.equal(r.slots.guests,3);assert.ok(!r.policy.tool)
 const f={SOFT:'bàn làm việc',AMOUNT:['một triệu rưỡi',1500000],UNIT:['mỗi đêm','NIGHT']}
 for(const refuses of [
   decide('Ưu tiên bàn làm việc, một triệu rưỡi mỗi đêm',f,'REFINE',{...criteria,preferences:[{attribute:'desk',value:false}]}),
   decide('Ưu tiên bàn làm việc, một triệu rưỡi mỗi đêm',{...f,AMOUNT:['1,5 triệu',1500000]}),
   decide('Ưu tiên bàn làm việc, một triệu rưỡi mỗi đêm',f,'REFINE',criteria,{fields:[...facts(f),facts(f)[0]]}),
   decide('Tìm theo ngân sách hiện tại, 2 triệu',{}),
   decide('Không ưu tiên bàn làm việc, một triệu rưỡi mỗi đêm',f),
   decide('So sánh Hải Phòng với Đà Lạt',{},'COMPARE'),
   decide('So sánh Hai Phong với Đà Lạt',{},'COMPARE')
 ])assert.ok(!refuses.slots&&!refuses.policy.tool&&!refuses.policy.change)
})
test('S15 demo planner carries only current criteria presence, no raw history, no conflicting negation instruction',()=>{
 const input={version:'plan-context-v3',today:'2026-12-24',timezone:'Asia/Ho_Chi_Minh',scope:'N',
   criteria:{arrival:criteria.checkIn,departure:criteria.checkOut,guests:2,total:3000000,sort:'RELEVANCE',mandatory:[],preferences:[]},
   parent:{text:'private-history'},recent:['private-history'],aliases:[]}
 for(const text of ['Tìm chỗ nghỉ cho hai đứa mình theo mức giá đã chọn','Ưu tiên bàn làm việc, một triệu rưỡi mỗi đêm','Chỉ so sánh hai phòng vừa rồi, không đặt']){
   const body=demoBody('planner',{...input,text})
   const request=JSON.parse(body.messages[1].content)
   assert.equal(request.criteria,undefined)
   assert.deepEqual(request.readOnly,{today:input.today,timezone:input.timezone,scope:'N',hasDates:true,hasGuests:true,hasBudget:true,aliases:[]})
   assert.equal(request.text,text)
   assert.doesNotMatch(JSON.stringify(body),/private-history|Use NO_ACTION for negation/)
   assert.match(body.messages[0].content,/COMPARE/)
   assert.match(body.messages[0].content,/SOFT/)
   assert.ok(Buffer.byteLength(JSON.stringify(body))+512<=4096)
 }
})
