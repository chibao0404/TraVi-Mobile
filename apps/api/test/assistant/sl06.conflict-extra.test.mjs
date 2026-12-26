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
for(const [name,text,p] of [
 ['missing change target','Tìm phòng cho bốn người nhưng thay tiêu chí',group],
 ['omitted dates','Chuyển ngày và ưu tiên bàn làm việc',desk],
 ['omitted preference','Ưu tiên yên tĩnh, tìm phòng cho bốn người',group],
 ['echo hides missing amount','Tìm phòng cho bốn người, ngân sách 1500000 toàn kỳ',{...echo,...group}],
 ['omitted unit','Ngân sách khoảng một triệu rưỡi mỗi đêm',{...budget,unit:'NONE',unitText:''}],
 ['turn cancelled',msg,both],
 ['room reference','Ưu tiên bàn làm việc',{...desk,refText:'phòng đó'}]
])test('C additional '+name,()=>{
 const r=run(text,p,name==='turn cancelled'?{turn:{...binding,id:'t',cancelled:true}}:{})
 assert(!r.tool&&!r.unitReview&&!r.draft?.amountVnd);assert.notEqual(r.reason,'CONFIRM')
})
