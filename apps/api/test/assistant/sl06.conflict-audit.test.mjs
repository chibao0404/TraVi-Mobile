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
function run(text,p={},patch={},ctx={},capture){
 const server={actor:binding.owner,activeTurn:'t',now:1000,today:'2026-12-25',context:{...context,...ctx},turn:{...binding,id:'t',cancelled:false},display:{...binding,rooms},allowed:new Set(rooms.map(r=>r.id)),...patch}
 const before=structuredClone(server)
 const result=decide(JSON.stringify({...empty,...p}),text,server,undefined,capture)
 assert.deepEqual(server,before);assert(!result.change)
 return result
}
for(const [id,text,p,expected,patch] of [
 ['verified',msg,both,'CONFIRM_VERIFIED_CHANGE'],
 ['same',fixtures[1].text,echo,'NO_CHANGE'],
 ['invalid',msg,{...both,unit:'TOTAL'},'VALIDATION_FAILED'],
 ['policy',msg,{...both,action:'REFUSE'},'POLICY_BLOCKED'],
 ['unvalidated','Đặt phòng, '+msg,both,'NOT_VALIDATED'],
 ['owner',msg,both,'POLICY_BLOCKED',{actor:'other'}]
])test('diagnostics '+id,()=>{
 let event
 run(text,p,patch,{},v=>{event=v})
 assert.equal(event.resolution,expected)
 assert.equal(event.requestedAction,p.action??'SEARCH_CURRENT')
 if(id==='verified'){
  assert.equal(event.conflict,true)
  assert.deepEqual(event.verifiedFields,['BUDGET','PREFERENCE'])
  assert.deepEqual(event.issues,[])
 }
 if(id==='invalid')assert(event.rejectionReason&&event.issues.length)
 assert(!/fixture|other|triệu|đêm|bàn|1500000|2000000|3000000/.test(JSON.stringify(event)))
 console.log(JSON.stringify({event:'ACTION_RESOLUTION',...event}))
})
