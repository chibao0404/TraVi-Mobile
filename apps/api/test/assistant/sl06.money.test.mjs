import test from 'node:test'
import assert from 'node:assert/strict'
import {decide} from '../../dist/modules/assistant/action/action-adapter.js'
const b={owner:'fixture',scope:'current_search',contextId:'N',revision:1,expires:900}
const server={actor:b.owner,now:300,today:'2026-12-25',activeTurn:'T',turn:{...b,id:'T',cancelled:false},
 context:{...b,guests:2,budgetTotalVnd:2000000,checkIn:'2026-12-28',checkOut:'2026-12-30',destination:'Đà Lạt',preferences:[]},allowed:new Set()}
const proposal={action:'PROPOSE_CHANGE',guests:0,amountVnd:1500000,unit:'NIGHT',preference:'NONE',rooms:[],guestText:'',amountText:'1500000',unitText:'mỗi đêm',preferenceText:'',refText:''}
const amount='một triệu rưỡi'
const base='Ngân sách khoảng '+amount+' mỗi đêm'
function run(text,change={}){
 const before=structuredClone(server)
 let diagnostic
 const r=decide(JSON.stringify({...proposal,...change}),text,server,d=>{diagnostic=d})
 assert.deepEqual(server,before)
 assert(!r.tool)
 return {r,diagnostic}
}
for(const [i,[raw,span,value=1500000]] of [
 [amount,amount],[amount,'1.500.000'],[amount,''],['một triệu năm trăm nghìn','1500000'],
 ['1,5 triệu','1500000'],['1.5 triệu','1,5 triệu'],['1.500.000 đồng','1500000'],
 ['1500000 VND',''],['850 nghìn','850000',850000],['950k','950000',950000],
 ['hai triệu','2 triệu',2000000],['1 triệu rưỡi','1500000']
].entries())test('exact monetary support '+i,()=>{
 const {r}=run('Ngân sách khoảng '+raw+' mỗi đêm',{amountText:span,amountVnd:value})
 assert.equal(r.reason,'CONFIRM');assert.equal(r.draft.budgetTotalVnd,value*2)
})
test('stay total verified separately',()=>{
 const {r}=run('Ngân sách một triệu rưỡi toàn kỳ',{unit:'TOTAL',unitText:'toàn kỳ'})
 assert.equal(r.reason,'CONFIRM');assert.equal(r.draft.budgetTotalVnd,1500000)
})
test('soft preference survives monetary normalization',()=>{
 const {r}=run('Ưu tiên phòng có bàn làm việc, ngân sách khoảng một triệu rưỡi mỗi đêm.',{preference:'DESK',preferenceText:'bàn làm việc'})
 assert.equal(r.reason,'CONFIRM');assert.equal(r.draft.preference,'DESK');assert.equal(r.draft.budgetTotalVnd,3000000)
})
for(const [i,[text,x]] of [
 [base,{amountVnd:0}],[base,{amountVnd:1900000}],[base,{amountText:'1900000'}],
 [base,{amountText:amount,amountVnd:1900000}],[base,{unit:'TOTAL'}],[base,{unitText:''}],
 ['Đừng tăng ngân sách cho hai khách lên một triệu rưỡi mỗi đêm'],
 ['Ngân sách từ một triệu đến một triệu rưỡi mỗi đêm'],
 [base+' hoặc 900 nghìn'],[base+' hoặc toàn kỳ'],['Ngân sách tối đa một triệu rưỡi mỗi đêm'],
 ['Ngân sách cũ một triệu rưỡi mỗi đêm, đổi thành hai triệu'],
 ['Ngân sách ăn uống một triệu rưỡi mỗi đêm'],['Phí đưa đón một triệu rưỡi mỗi đêm'],
 ['Ngân sách cho 2 khách 2 đêm',{amountVnd:2,amountText:'2',unitText:'đêm'}],
 ['Ngân sách 1,5 triệu cho hai đêm',{unitText:'đêm'}],
 ['Ngân sách một triệu rưỡi mỗi đêm, thêm một triệu rưỡi mỗi đêm'],
 ['Ngân sách 1.500.000 triệu mỗi đêm'],['Ngân sách hơn một triệu rưỡi mỗi đêm'],
 ['Ngân sách 1,5 triệu mỗi đêm mỗi người'],[base+' không phải ngân sách phòng'],
 ['Giá cũ một triệu rưỡi mỗi đêm',{amountText:amount}],
 ['Ngân sách dưới một triệu rưỡi mỗi đêm',{amountText:amount}],
 ['Ngân sách ăn uống một triệu rưỡi mỗi đêm',{amountText:amount}],
 ['Ngân sách 1,5 triệu mỗi đêm',{amountText:'1,5',amountVnd:1}],
 ['Ngân sách một triệu rưỡi mỗi đêm cho ba khách',{guests:2}]
].entries())test('reject unsafe monetary change '+i,()=>{
 const {r}=run(text,x);assert.notEqual(r.reason,'CONFIRM');assert(!r.unitReview)
})
for(const [code,x] of Object.entries({AMOUNT_MISSING:{amountVnd:0},SPAN_EMPTY:{amountText:''},SPAN_NOT_LITERAL:{amountText:'1500000'},VALUE_UNSUPPORTED:{amountText:amount,amountVnd:1700000}})){
 test('safe diagnostic '+code,()=>{
  const {diagnostic:d}=run(base,x)
  assert.equal(d.amount,code);assert.equal(d.unit,'VERIFIED')
  assert.equal(d.verified,code==='SPAN_EMPTY'||code==='SPAN_NOT_LITERAL')
  assert(!/1500000|triệu|đêm|fixture/.test(JSON.stringify(d)))
 })
}
test('report simultaneous problems without source values',()=>{
 const {diagnostic:d}=run(base,{amountVnd:0,unit:'TOTAL',preference:'DESK',amountText:'secret-sentinel'})
 assert.equal(d.amount,'AMOUNT_MISSING');assert.equal(d.unit,'INVALID')
 assert.equal(d.preference,'INVALID');assert(d.issues.includes('PREFERENCE')&&d.issues.includes('UNIT')&&d.issues.includes('AMOUNT'))
 assert(!JSON.stringify(d).includes('sentinel'))
})

test('normalized amount and polite question retain confirmation',()=>{
 const {r}=run(base+' được không?')
 assert.equal(r.reason,'CONFIRM')
})
for(const [i,[text,x]] of [
 [base+' cho taxi'],[base+' cho tiền ăn'],[base,{amountText:'không 1500000'}],
 ['Ngân sách 1,5 triệu rưỡi mỗi đêm',{amountVnd:2000000,amountText:'2000000'}],
 ['Ngân sách tối đa một triệu rưỡi',{amountText:amount,unit:'NONE',unitText:''}],
 ['Ngân sách một triệu rưỡi hoặc hai triệu',{amountText:amount,unit:'NONE',unitText:''}],
 ['Ngân sách từ 1 đến 1,5 triệu mỗi đêm'],['Ngân sách một triệu rưỡi mỗi đêm, không tăng'],
 ['Ngân sách 1,5 triệu mỗi đêm',{amountVnd:1600000,amountText:'1600000'}]
].entries())test('reject ambiguous or conflicting evidence '+i,()=>{
 const {r}=run(text,x);assert.notEqual(r.reason,'CONFIRM');assert(!r.unitReview)
})
test('verified desk after the monetary phrase',()=>{
 const {r}=run(base+', ưu tiên bàn làm việc.',{preference:'DESK',preferenceText:'bàn làm việc'})
 assert.equal(r.reason,'CONFIRM');assert.equal(r.draft.preference,'DESK');assert.equal(r.draft.budgetTotalVnd,3000000)
})
test('reject a literal transport cost as a lodging proposal',()=>{
 const {r}=run('Tiền taxi một triệu rưỡi mỗi đêm',{amountText:amount})
 assert.notEqual(r.reason,'CONFIRM')
})
const missingUnit={unit:'NONE',unitText:''}
for(const [i,text] of [
 base+' cho taxi',base+' cho tiền ăn','Tiền taxi khoảng '+amount+' mỗi đêm',
 'Chi phí di chuyển tầm '+amount+' mỗi đêm',base+' cho vé tham quan',
 'Tối thiểu '+amount+' mỗi đêm','Đừng nâng ngân sách lên '+amount+' mỗi đêm'
].entries())for(const [kind,amountText] of Object.entries({literal:amount,normalized:'1500000',empty:''})){
 test('reject incompatible price '+i+' '+kind,()=>{
  const {r}=run(text,{amountText})
  assert.notEqual(r.reason,'CONFIRM');assert(!r.unitReview);assert.equal(r.draft?.amountVnd,undefined)
 })
}
for(const [i,text] of [
 'Tiền taxi '+amount,'Tối thiểu '+amount,'Ngân sách '+amount+' cho tiền ăn',
 'Tiền vé khoảng '+amount,'Ngân sách '+amount+' cho xe đưa đón',
 'Đừng nâng ngân sách lên '+amount,'Ngân sách '+amount+' hoặc hai triệu'
].entries())test('no unsafe unit draft '+i,()=>{
 const {r}=run(text,{...missingUnit,amountText:amount})
 assert.notEqual(r.reason,'CONFIRM');assert(!r.unitReview);assert.equal(r.draft?.amountVnd,undefined)
})
for(const [i,amountText] of [amount,'1500000',''].entries())test('polite room budget '+i,()=>{
 const {r}=run(base+' nhé!',{amountText})
 assert.equal(r.reason,'CONFIRM');assert.equal(r.draft.budgetTotalVnd,3000000)
})
test('polite unit clarification',()=>{
 const {r}=run('Ngân sách '+amount+' nhé',{...missingUnit,amountText:amount})
 assert(r.unitReview);assert.equal(r.draft.amountVnd,1500000)
})
