import test from 'node:test'
import assert from 'node:assert/strict'
import {authorize} from '../../dist/modules/assistant/intent/intent.js'
import {demoBody} from '../../dist/evaluation/ai-demo.js'
import {structuredRequest} from '../../dist/evaluation/ai-admission.js'
const ctx={checkIn:'2026-12-28',checkOut:'2026-12-30',guests:2,budgetTotalVnd:2000000,preferences:[],mandatory:[],sort:'RELEVANCE'}
const field=(key,raw,value=0,tag='SET')=>({key,tag,value,raw})
function mock(text,fields=[],intent='SEARCH',rooms=[]){
 const events=[]
 const decision=authorize({version:'intent-v4',intent,secondary:'NONE',uncertain:false,fields},text,ctx,undefined,rooms,'2026-12-24',true,rooms.length?'PREVIOUS':'NONE',(reason,detail)=>events.push({reason,detail}))
 return {...decision,events}
}
const owner='Hai đứa mình muốn kiếm chỗ nghỉ ở Đà Lạt, tầm giá đang chọn còn phòng nào ổn không?'
test('D1 D2 mock reuse and explicit restatement do not patch',()=>{
 for(const d of [mock('Còn chỗ nào trong tầm giá này?'),mock(owner),mock(owner,[field('GUESTS','Hai đứa',2)]),mock('Vẫn là hai người',[field('GUESTS','hai người',2)])]){
  assert.equal(d.policy.tool,'search_rooms');assert.ok(!d.slots&&!d.policy.change)
 }
})
test('D3 D4 mock explicit edits retain the other criteria and require confirmation',()=>{
 const single=mock('Đổi thành ba khách',[field('GUESTS','ba khách',3)],'REFINE')
 assert.equal(single.policy.status,'NEEDS_INPUT');assert.equal(single.slots.guests,3)
 assert.equal(single.slots.amount,undefined);assert.equal(single.slots.arrival,undefined)
 const multi=mock('Ba người, một triệu mỗi đêm, ưu tiên bàn làm việc',[field('GUESTS','Ba người',3),field('VND','một triệu',1000000,'EXACT'),field('UNIT','mỗi đêm',0,'NIGHT'),field('SOFT','bàn làm việc',0,'DESK')],'REFINE')
 assert.equal(multi.policy.status,'NEEDS_INPUT');assert.equal(multi.slots.guests,3)
 assert.equal(multi.slots.amount,1000000);assert.equal(multi.slots.unit,'NIGHT');assert.deepEqual(multi.slots.preferences,['desk'])
 assert.ok(!single.policy.tool&&!multi.policy.tool)
})
const rooms=[{name:'Phòng Sáng',id:'a'},{name:'Phòng Gỗ',id:'b'}]
test('D5 mock compare only valid bound references',()=>{
 const refs=rooms.map(({name},i)=>field(i?'SECOND':'REF',name,i+1,'PREVIOUS'))
 const text='So sánh Phòng Sáng với Phòng Gỗ'
 assert.deepEqual(mock(text,refs,'COMPARE',rooms).pair,['a','b'])
 assert.equal(mock(text,refs,'COMPARE').policy.tool,undefined)
})
test('D6 D7 mock first invalid evidence blocks entire proposal, no values in diagnostics',()=>{
 for(const [text,bad,code] of [
  [owner,field('ARRIVAL','2026-12-28',20261228),'SPAN_ABSENT'],
  [owner,field('VND','2000000',2000000,'EXACT'),'SPAN_ABSENT'],
  [owner,field('GUESTS','Hai đứa',4),'NUMERIC_MISMATCH'],
  ['21 khách',field('GUESTS','21 khách',21),'OUT_OF_RANGE'],
  ['một tối',field('UNIT','một tối',0,'TOTAL'),'UNIT_MISMATCH'],
  ['Wi-Fi',field('SOFT','Wi-Fi',0,'DESK'),'ATTRIBUTE_MISMATCH'],
  ['Hai người',field('GUESTS','Hai người',2,'ASC'),'TAG_MISMATCH']
 ]){
  const fields=bad.key==='ARRIVAL'?[field('GUESTS','Hai đứa',2),bad,field('DEPARTURE','2026-12-30',20261230)]:[bad]
  const d=mock(text,fields)
  assert.equal(d.policy.status,'NEEDS_INPUT');assert.ok(!d.policy.tool&&!d.slots&&!d.policy.change)
  assert.deepEqual(d.events,[{reason:'INVALID_EVIDENCE',detail:{key:bad.key,tag:bad.tag,code}}])
 }
})
test('serialized planner wire is invariant to inherited values, keeps reference aliases, stays within budget',()=>{
 const input={version:'plan-context-v3',today:'2026-12-24',timezone:'Asia/Ho_Chi_Minh',scope:'N',text:owner,
  parent:null,recent:[],criteria:{arrival:ctx.checkIn,departure:ctx.checkOut,guests:2,total:2000000,sort:'RELEVANCE',mandatory:[],preferences:[]},
  binding:'PREVIOUS',aliases:rooms.map((r,i)=>({alias:'r'+(i+1),label:r.name}))}
 const body=demoBody('planner',input)
 const wire=JSON.stringify(body),data=JSON.parse(body.messages[1].content)
 assert.deepEqual(body,structuredRequest('planner',{...input,criteria:{...input.criteria,arrival:'2027-01-05',departure:'2027-01-09',guests:6,total:9800000,sort:'PRICE_ASC',mandatory:['wifi']}}))
 assert.deepEqual(data,{text:owner,readOnly:{today:input.today,timezone:input.timezone,scope:'N',hasDates:true,hasGuests:true,hasBudget:true,binding:'PREVIOUS',aliases:input.aliases}})
 assert.equal(body.response_format.json_schema.strict,true)
 const empty=JSON.parse(demoBody('planner',{...input,criteria:{}}).messages[1].content).readOnly
 assert.equal(empty.hasDates||empty.hasGuests||empty.hasBudget,false)
 const facts={version:'compose-context-v3',cards:[1,2,3].map(i=>({alias:'r'+i,version:1,total:1800000,asOf:'2026-12-24T00:00:00.000Z',source:'CATALOG',verified:['wifi','desk']}))}
 const final=demoBody('final',facts)
 const bytes=[wire,JSON.stringify(final)].map(s=>Buffer.byteLength(s))
 const reservation=bytes[0]+bytes[1]+1024+body.max_completion_tokens+final.max_completion_tokens
 console.log({bytes,reservation})
 assert.ok(bytes.every(b=>b+512<=4096));assert.ok(reservation<=7000)
})
