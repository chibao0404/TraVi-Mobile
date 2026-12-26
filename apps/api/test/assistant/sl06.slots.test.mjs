import {searchSlots} from '../../dist/modules/assistant/intent/search-intent.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../../dist/modules/assistant/intent/policy.js'
const c={guests:2,locationId:'dl',checkIn:'2026-12-28',checkOut:'2026-12-30',budgetTotalVnd:2000000}
for(const text of ['Tìm phòng cho 4 người ở Đà Lạt từ 28/12, anh chưa biết ngày trả phòng.','Tim phong cho 4 khach, chua bit ngay tra']){
 test('A '+text,()=>{const p=plan(text,c);assert.equal(p.resume,'dates');assert.equal(p.slots.guests,4);assert.equal(p.change,undefined)})
}
for(const s of ['1 triệu 5','1 trieuu 5','1,5 triệu','1 triệu rưỡi','1.500.000đ','1500k']){
 test('E '+s,()=>assert.equal(plan('Ngân sách '+s,c).amount,1500000))
}
for(const n of [1,2,3])test('E nightly '+n,()=>assert.equal(plan('1 triệu 5 mỗi đêm',{...c,checkOut:'2026-12-'+(28+n)}).change.budgetTotalVnd,n*1500000))
for(const s of ['0k','1 triệu 55','1 triệu 5 USD','-500k','1 triệu 5 hoặc 2 triệu','3000000000đ','1..500k','1 triệu 5 6','1 triệu - 2 triệu','500k EUR']){
 test('E reject '+s,()=>{const p=plan('Ngân sách '+s+' toàn kỳ',c);assert.equal(p.change,undefined);assert.equal(p.tool,undefined);assert.equal(p.amount,undefined)})
}
test('A03 composite',()=>assert.deepEqual(plan('Tìm phòng cho 4 khách, ngân sách 800.000 đồng mỗi đêm',c).change,{guests:4,budgetTotalVnd:1600000}))

for(const raw of ['-500k','âm 1 triệu','0k','âm 1,5 triệu','−800 nghìn']){
 test('E06 Q05 explicit uncertainty before slot extraction '+raw,()=>{
   const text='Tìm phòng ngân sách '+raw
   const decision=plan(text,c)
   const flow=searchSlots(text,c,decision)
   assert.equal(flow.kind,'uncertain')
   assert.equal(flow.slots,undefined)
   assert.equal(decision.amount,undefined)
   assert.equal(decision.change,undefined)
   assert.equal(decision.tool,undefined)
 })
}
