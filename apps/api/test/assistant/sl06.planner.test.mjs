import test from 'node:test'
import assert from 'node:assert/strict'
import {structuredRequest} from '../../dist/evaluation/ai-admission.js'
import {demoBody} from '../../dist/evaluation/ai-demo.js'
import {authorize} from '../../dist/modules/assistant/intent/intent.js'
const ctx={guests:2,budgetTotalVnd:2000000,checkIn:'2026-12-28',checkOut:'2026-12-30',preferences:[]}
const wire={version:'plan-context-v3',today:'2026-12-24',timezone:'Asia/Ho_Chi_Minh',scope:'N',criteria:{arrival:ctx.checkIn,departure:ctx.checkOut,total:ctx.budgetTotalVnd,guests:2,sort:'RELEVANCE',mandatory:[],preferences:[]},parent:null,recent:[],aliases:[]}
test('same strict planner and composer prompt on both paths',()=>{
 const input={...wire,text:'Muốn tìm chỗ nghỉ đúng tầm giá'}
 const body=demoBody('planner',{...input,parent:{id:'private'},recent:['private']})
 assert.deepEqual(body,structuredRequest('planner',input))
 assert.equal(body.response_format.json_schema.strict,true)
 for(const key of ['SEARCH','COMPARE','REFUSE','REFINE'])assert.ok(body.messages[0].content.includes(key+'='))
 const facts={version:'compose-context-v3',cards:[{alias:'r1',version:1,total:1600000,asOf:'2026-12-24T00:00:00.000Z',source:'CATALOG',verified:[]}]}
 assert.deepEqual(demoBody('final',facts),structuredRequest('final',facts))
})
function decide(text,intent,fields=[],uncertain=false,rooms=[]){
 const reasons=[]
 const result=authorize({version:'intent-v4',intent,secondary:'NONE',fields,uncertain},text,ctx,undefined,rooms,wire.today,true,rooms.length?'PREVIOUS':'NONE',reason=>reasons.push(reason))
 return {...result,reasons}
}
for(const text of ['Tìm phòng cho mình','Tim phong cho ky nay','Đợt này có nơi nào vừa túi tiền?','Tụi mình cần chỗ ở theo ngày đang chọn']){
 test('mock reuse without overrides '+text,()=>{
  assert.equal(decide(text,'SEARCH').policy.tool,'search_rooms')
  assert.deepEqual(decide(text,'REFUSE').reasons,['MODEL_REFUSE'])
  assert.deepEqual(decide(text,'SEARCH',[],true).reasons,['UNCERTAIN'])
 })
}
test('mock reference, edit, invalid evidence and unrelated request',()=>{
 const rooms=[{id:'a',name:'Phòng Gỗ'},{id:'b',name:'Phòng Sáng'}]
 const refs=rooms.map(({name},i)=>({key:i?'SECOND':'REF',tag:'PREVIOUS',raw:name,value:i+1}))
 assert.deepEqual(decide('So sánh Phòng Gỗ với Phòng Sáng','COMPARE',refs,false,rooms).pair,['a','b'])
 assert.equal(decide('Chuyển thành ba khách','REFINE',[{key:'GUESTS',tag:'SET',raw:'ba khách',value:3}]).slots.guests,3)
 assert.deepEqual(decide('Bốn người','SEARCH',[{key:'GUESTS',tag:'SET',raw:'Bốn người',value:2}]).reasons,['INVALID_EVIDENCE'])
 assert.equal(decide('Hướng dẫn nấu mì','REFUSE').policy.status,'REFUSED')
})
