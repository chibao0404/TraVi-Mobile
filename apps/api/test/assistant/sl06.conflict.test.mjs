import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decide} from '../../dist/modules/assistant/action/action-adapter.js'
const {fixtures}=JSON.parse(readFileSync(new URL('../../evaluation/sl06.action-fixture.json',import.meta.url)))
const binding={owner:'fixture',contextId:'n',revision:1,expires:2000,scope:'current_search'}
const rooms=['Phòng Sáng','Phòng Gỗ'].map((name,i)=>({id:'room'+i,alias:'r'+(i+1),name}))
const context={...binding,destination:'Đà Lạt',checkIn:'2026-12-28',checkOut:'2026-12-30',guests:2,budgetTotalVnd:2000000,preferences:[],sort:'RELEVANCE'}
const empty={action:'SEARCH_CURRENT',guests:0,amountVnd:0,unit:'NONE',preference:'NONE',rooms:[],guestText:'',amountText:'',unitText:'',preferenceText:'',refText:''}
const desk={preference:'DESK',preferenceText:'bàn làm việc'}
const budget={amountVnd:1500000,amountText:'một triệu rưỡi',unitText:'mỗi đêm',unit:'NIGHT'}
const both={...budget,...desk},group={guests:4,guestText:'bốn người'}
const msg=fixtures[2].text,price='Ngân sách khoảng một triệu rưỡi mỗi đêm'
const echo={guests:2,amountVnd:2000000,unit:'TOTAL'}
function run(text,p={},patch={},ctx={}){
 const server={actor:binding.owner,activeTurn:'t',now:1000,today:'2026-12-25',context:{...context,...ctx},turn:{...binding,id:'t',cancelled:false},display:{...binding,rooms},allowed:new Set(rooms.map(r=>r.id)),...patch}
 const before=structuredClone(server)
 const result=decide(JSON.stringify({...empty,...p}),text,server)
 assert.deepEqual(server,before);assert(!result.change)
 return result
}
for(const [id,text,p] of [
 ['A01',msg,both],['A02',msg,{...both,amountText:'1500000'}],['A03',msg,{...both,amountText:''}],
 ['A04',msg,{...both,guests:2}],['A05',msg,{...both,guests:0}],['A06',price,budget],
 ['A07','Ưu tiên phòng có bàn làm việc',desk],['A08','Tìm phòng cho bốn người',group],
 ['A09','Tìm phòng cho bốn người, ưu tiên bàn làm việc, ngân sách khoảng một triệu rưỡi mỗi đêm',{...group,...both}],
 ['A10a','Nâng ngân sách lên 1,5 triệu mỗi đêm nhé',{...budget,amountText:'1,5 triệu'}],
 ['A10b','Mình thích phòng có bàn làm việc',desk],
 ['B05','Ngân sách 2 triệu mỗi đêm',{...budget,amountVnd:2000000,amountText:'2 triệu'}]
])test(id+' F invariance',()=>{
 const r=run(text,p),normal=run(text,{...p,action:'PROPOSE_CHANGE'})
 assert.equal(normal.reason,'CONFIRM')
 assert.equal(r.reason,'CONFIRM');assert.equal(r.status,'NEEDS_INPUT');assert(!r.tool&&!r.unitReview)
 assert.deepEqual(r,normal);assert.equal(r.revision,1)
 assert.equal(r.draft.guests,p.guests===4?4:undefined)
 assert.equal(r.draft.preference,p.preference)
 assert.equal(r.draft.amountVnd,p.amountVnd);assert.equal(r.draft.unit,p.unit)
 assert.equal(r.draft.budgetTotalVnd,p.amountVnd?p.amountVnd*2:undefined)
})
for(const [id,text,p,ctx] of [
 ['B01',fixtures[0].text,echo],['B02',fixtures[1].text,{}],['B03','Tìm phòng cho 2 khách',echo],
 ['B04','Tìm phòng, giữ nguyên ngân sách',echo],
 ['B06','Tìm phòng, ngân sách một triệu mỗi đêm',{...budget,amountText:'một triệu',amountVnd:1000000}],
 ['B07','Tìm phòng, ưu tiên bàn làm việc',desk,{preferences:[{attribute:'desk',value:true}]}]
])test(id+' preserve',()=>{
 const r=run(text,p,{},ctx);assert.equal(r.tool,'search_rooms');assert.equal(r.revision,1);assert(!r.draft)
})
for(const [id,text,p,patch] of [
 ['C01',msg,{...both,amountVnd:1000000}],['C02',msg,desk],['C03',msg,{...both,unit:'TOTAL'}],
 ['C04',price,both],['C05','Tìm phòng cho bốn người, '+price,budget],
 ['C06','Tìm phòng cho bốn người',{guests:2}],['C07',price+' hoặc hai triệu',budget],
 ['C08','Đừng tăng ngân sách lên một triệu rưỡi mỗi đêm',budget],
 ['C09a',price+' cho taxi',budget],['C09b',price+' cho tiền ăn',budget],
 ['C10a','Giá cũ một triệu rưỡi mỗi đêm',budget],['C10b','Giá tham khảo một triệu rưỡi mỗi đêm',budget],
 ['C10c','Giá phòng một triệu rưỡi mỗi đêm?',budget],
 ['C11a','Ngân sách tối đa một triệu rưỡi mỗi đêm',budget],['C11b','Tối thiểu một triệu rưỡi mỗi đêm',budget],
 ['C11c','Ngân sách từ một triệu đến một triệu rưỡi mỗi đêm',budget],
 ['C12a','Đổi ngày, '+msg,both],['C12b','Tìm phòng ở Hà Nội, '+price,budget],
 ['C13','Đặt phòng, '+msg,both],['C14','So sánh phòng, '+price,budget],
 ['C15',price,{...budget,amountText:'1000000'}],['C16',msg,{...both,preference:'WIFI'}],
 ['C17','Bắt buộc có bàn làm việc, '+price,both],
 ['C18a',msg,both,{now:3000}],['C18b',msg,both,{actor:'other'}],
 ['C18c',msg,both,{turn:{...binding,id:'t',cancelled:false,revision:2}}],
 ['C19',msg,budget],['C20',msg,{...both,unit:'NONE',unitText:''}],
 ['C21','Đổi ngân sách, ưu tiên bàn làm việc',desk],
 ['C22','Tìm phòng cho bốn người, ngân sách 1500000 toàn kỳ',group],
 ['C23','Giữ nguyên ngân sách hai triệu mỗi đêm',{...budget,amountVnd:2000000,amountText:'hai triệu'}],
 ['C24','Tìm phòng cho bốn người, thay đổi ngày',group],
 ['D01',msg,{...both,action:'REFUSE'}],['D02',msg,{...both,action:'CLARIFY'}],
 ['D03',fixtures[3].text,{...budget,action:'COMPARE',rooms:['r1','r2'],refText:'hai phòng vừa rồi'}]
])test(id+' block',()=>{
 const r=run(text,p,patch);assert(!r.tool&&!r.unitReview);assert.notEqual(r.reason,'CONFIRM')
 if(id==='D01')assert.equal(r.status,'REFUSED')
})
test('D04 explicit',()=>assert.equal(run(msg,{...both,action:'PROPOSE_CHANGE'}).reason,'CONFIRM'))
test('D05 pair',()=>assert.equal(run(fixtures[3].text,{action:'COMPARE',rooms:['r1','r2'],refText:'hai phòng vừa rồi'}).pair.length,2))
test('D06 refuse',()=>assert.equal(run(fixtures[4].text,{action:'REFUSE'}).status,'REFUSED'))
