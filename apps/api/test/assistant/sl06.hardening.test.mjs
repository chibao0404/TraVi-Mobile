import test from 'node:test'
import assert from 'node:assert/strict'
import {authorize} from '../../dist/modules/assistant/intent/intent.js'
import {proposal,demoMock,demoBody} from '../../dist/evaluation/ai-demo.js'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const field=(key,raw,value=0,tag='SET')=>({key,raw,value,tag})
const vnd=(raw,n)=>field('VND',raw,n,'EXACT')
const nightly=field('UNIT','mỗi đêm',0,'NIGHT')
const context={guests:2,budgetTotalVnd:3000000,checkIn:'2026-12-28',checkOut:'2026-12-30',preferences:[]}
function decide(text,...fields){
 return authorize({version:'intent-v4',intent:'SEARCH',secondary:'NONE',fields,uncertain:false},text,context,undefined,[],'2026-12-24',true)
}
for(const [text,...fields] of [
 ['Tìm phòng cho bốn người',field('GUESTS','bốn người',2)],
 ['Tìm phòng nghỉ cuối tháng',field('GUESTS','cuối tháng',6)],
 ['Một triệu năm trăm nghìn mỗi đêm',vnd('Một triệu năm trăm nghìn',1900000),nightly],
 ['Một triệu một tối',vnd('Một triệu',1000000),field('UNIT','một tối',0,'TOTAL')],
 ['Tìm cho sáu khách',field('GUESTS','sáu khách',3)],
 ['Ba triệu hai trăm ngàn mỗi đêm',vnd('Ba triệu hai trăm ngàn',3500000),nightly],
 ['Hai triệu mỗi tối',vnd('Hai triệu',2000000),field('UNIT','mỗi tối',0,'TOTAL')],
 ['Hai triệu mỗi đêm',vnd('Hai triệu',2000000),field('UNIT','mỗi đêm',0,'TOTAL')],
 ['Cần nghỉ qua đêm',field('GUESTS','nghỉ',2)],
 ['Hai triệu cuối tuần',vnd('Hai triệu',2000000),field('UNIT','cuối tuần',0,'TOTAL')]
])test('reject '+text,()=>{
 const r=decide(text,...fields)
 assert.equal(r.policy.status,'NEEDS_INPUT');assert.ok(!r.policy.tool&&!r.slots&&!r.policy.change&&!r.policy.amount)
})
test('matching values still reach review',()=>{
 assert.equal(decide('Tìm cho bốn người',field('GUESTS','bốn người',4)).slots.guests,4)
 assert.equal(decide('Một triệu một tối',vnd('Một triệu',1000000),field('UNIT','một tối',0,'NIGHT')).slots.unit,'NIGHT')
 assert.equal(decide('Hai triệu năm trăm nghìn mỗi đêm',vnd('Hai triệu năm trăm nghìn',2500000),nightly).slots.amount,2500000)
})
const ledger=()=>{const base=mkdtempSync(join(tmpdir(),'permit-'));mkdirSync(join(base,'live'));return base}
const open=(base,p,read=()=>p)=>demoMock(base,p,read,async()=>{throw Error('lost')},()=>{})
test('closed permits are immutable and distinct grants are independently authorized',()=>{
 const root=ledger(),now=Date.now(),first=proposal('old','past',now-2400000,'WORK')
 const slot=join(root,'live','slot-0');mkdirSync(slot)
 for(const [name,data] of Object.entries({grant:first,closed:{},STOP:{},'attempt-0.reserved':{at:now-2200000,total:3450}}))writeFileSync(join(slot,name),JSON.stringify(data))
 const files=()=>readdirSync(slot).map(n=>readFileSync(join(slot,n),'utf8'))
 const before=files()
 assert.throws(()=>open(root,first))
 assert.throws(()=>open(root,proposal('old','past',now,'WORK')))
 const next=proposal('snap','new',now,'WORK')
 assert.equal(next.cap,7)
 assert.throws(()=>open(root,next,()=>first))
 assert.throws(()=>open(root,{...next,cap:10}))
 assert.throws(()=>open(root,{...next,snapshot:'wrong'},()=>next))
 const run=open(root,next)
 assert.equal(run.available,6)
 assert.throws(()=>open(root,proposal('snap','other',now,'OWNER')))
 run.stop()
 assert.deepEqual(files(),before)
 assert.throws(()=>open(root,next))
 const owner=proposal('snap','owner',Date.now(),'OWNER')
 assert.equal(owner.cap,10)
 open(root,owner).stop()
 assert.deepEqual(files(),before)
})
test('reservation ledger counts previous attempts across independent grants, including unknown outcomes',()=>{
 for(const [count,role,error] of [[7,'WORK','CAP'],[10,'OWNER','CAP'],[74,'WORK','CAP'],[1,'WORK','PACE']]){
   const base=ledger(),dir=join(base,'live','slot-0'),now=Date.now()
   mkdirSync(dir)
   const old=count===74?{id:'legacy',mode:'LOCAL_ANDROID_DEMO'}:proposal('old','past',now-2400000,role)
   for(const [n,v] of Object.entries({grant:old,STOP:{},closed:{}}))writeFileSync(join(dir,n),JSON.stringify(v))
   for(let i=0;i<count;i++)writeFileSync(join(dir,'attempt-'+i+'.reserved'),JSON.stringify({at:now-(count===1?5000:2300000),total:count===74?1500:3000}))
   assert.throws(()=>open(base,proposal('fresh','new',now,role)),new RegExp(error))
   assert.deepEqual(readdirSync(join(base,'live')),['slot-0'])
 }
})
test('an expired or substituted approval cannot open, global STOP dominates',()=>{
 const base=ledger(),now=Date.now(),grant=proposal('runtime','id',now,'WORK')
 assert.throws(()=>open(base,proposal('runtime','expired',now-1210000,'WORK')))
 assert.throws(()=>open(base,{...grant,expires:grant.expires+1}))
 assert.throws(()=>open(base,grant,()=>({...grant,role:'OWNER'})))
 writeFileSync(join(base,'STOP'),'')
 assert.throws(()=>open(base,grant))
 assert.equal(readdirSync(join(base,'live')).length,0)
})

test('live planner illustrates the strict array wire shape without supplying user criteria',()=>{
 const body=demoBody('planner',{version:'plan-context-v3',scope:'N',aliases:[],criteria:{arrival:context.checkIn,departure:context.checkOut,total:context.budgetTotalVnd,guests:context.guests},text:'Tim cho nghi'})
 const schema=body.response_format.json_schema
 assert.equal(schema.strict,true)
 assert.equal(schema.schema.properties.fields.type,'array')
 assert.match(body.messages[0].content,/"fields":\[\]/)
 assert.ok(!body.messages[0].content.includes('3000000'))
 assert.deepEqual(JSON.parse(body.messages[1].content),{text:'Tim cho nghi',readOnly:{scope:'N',hasDates:true,hasGuests:true,hasBudget:true,aliases:[]}})
})

test('new grant counts four legacy WORK attempts at old cap without renewal',()=>{
 const root=ledger(),now=Date.now()
 for(const [i,count] of [1,3].entries()){
  const dir=join(root,'live','slot-'+i);mkdirSync(dir)
  const grant={...proposal('prior','prior'+i,now-1800000,'WORK'),cap:5}
  for(const [n,v] of Object.entries({grant,STOP:{},closed:{}}))writeFileSync(join(dir,n),JSON.stringify(v))
  for(let n=0;n<count;n++)writeFileSync(join(dir,n+'.reserved'),JSON.stringify({at:now-600000,total:3550}))
  assert.throws(()=>open(root,grant))
 }
 const run=open(root,proposal('new','fresh',now,'WORK'))
 assert.equal(run.available,3)
 run.stop()
})
test('rolling legacy reservations plus WORK 7: inclusive 80 and 180000, reject one token over',()=>{
 for(const delta of [0,1]){
  const base=ledger(),dir=join(base,'live','slot-0'),now=Date.now()
  mkdirSync(dir)
  for(const [n,v] of Object.entries({grant:{id:'legacy',mode:'LOCAL_ANDROID_DEMO'},STOP:{},closed:{}}))writeFileSync(join(dir,n),JSON.stringify(v))
  for(let i=0;i<73;i++)writeFileSync(join(dir,i+'.reserved'),JSON.stringify({at:now-2300000,total:i?1974:144160-72*1974+delta}))
  const attempt=()=>open(base,proposal('fresh','new',now,'WORK'))
  if(delta)assert.throws(attempt,/CAP/)
  else assert.doesNotThrow(attempt)
 }
})
