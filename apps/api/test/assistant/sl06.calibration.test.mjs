import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {attachAuthorizedSmoke,attachCalibration,rehearseCalibration,rehearse,model,endpoint,dryProfile,digest} from '../../dist/evaluation/ai-admission.js'

const input={version:'plan-context-v3',today:'2026-12-24',timezone:'Asia/Ho_Chi_Minh',scope:'N',criteria:{arrival:'2026-12-28',departure:'2026-12-30',guests:2,total:3000000,sort:'RELEVANCE',mandatory:[],preferences:[]},parent:null,recent:[],aliases:[],text:'Còn chốn nào cho mình nghỉ chân?'}
const final={version:'compose-context-v3',cards:[1600000,1800000,2200000].map((total,i)=>({alias:'r'+(i+1),version:1,total,asOf:'2026-12-24T00:00:00.000Z',source:'CATALOG',verified:i?['wifi','desk']:['wifi']}))}
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const seal=ticket=>({ticket,signature:sign(null,Buffer.from(JSON.stringify(ticket)),privateKey).toString('base64')})
const runtime={sha:'1'.repeat(40),tree:'2'.repeat(40),bundle:digest('fake')}
function sample(mode){
 const root=mkdtempSync(join(tmpdir(),'sl06-cal-')),dir=join(root,'rehearsal','slot-0')
 mkdirSync(join(root,'rehearsal'))
 const now=Date.now(),port={},calls=[]
 const proof={kind:'FIRST_SAMPLE',project:'TraVi-Mobile-Dev',validUntil:now+60000,exclusive24h:true,freeOnly:true,zdr:true,entitled:true,protectedMount:true,independentOwner:true,credentialMapped:true,estimateRiskAccepted:true,rpm:10,rpd:100,tpm:8000,tpd:200000}
 const ticket={...runtime,mode:'CALIBRATION_TEST',project:proof.project,scope:'SYNTHETIC_N',ownerApproval:digest('fake'),proof:digest(proof),paidCapMicroUsd:0,profile:'intent-v4/compose-v3',approval:dryProfile,model,url:endpoint,id:digest(mode),subject:digest('fake'),turn:digest('test'),revision:1,payload:digest(input),issued:now,expires:now+30000,maxAttempts:mode==='single'?1:2,maxTokens:mode==='budget'?5000:7000,price:'33/71',zdr:true,paid:false,freeOnly:true}
 const read=f=>JSON.parse(readFileSync(join(dir,f)))
 const send=async(url,init)=>{
   const stage=calls.length?'final':'planner'
   calls.push(stage)
   if(mode==='timeout')throw Error('simulated lost ACK')
   assert.equal(read(stage+'.reserved').wire,digest(init.body))
   assert.equal(url,endpoint)
   if(mode==='stop')writeFileSync(join(root,'STOP'),'')
   const headers={'x-ratelimit-remaining-requests':'5','x-ratelimit-remaining-tokens':'4500','x-ratelimit-reset-requests':'1h2m','x-ratelimit-reset-tokens':'4.2s','set-cookie':'discard'}
   if(mode==='missing')delete headers['x-ratelimit-reset-requests']
   if(mode==='invalid')headers['x-ratelimit-reset-tokens']='invalid'
   if(mode==='ambiguous')headers['x-ratelimit-reset-tokens']='99h'
   if(mode==='low')headers['x-ratelimit-remaining-tokens']='3000'
   if(mode==='zero')headers['x-ratelimit-remaining-requests']='0'
   const content=stage==='planner'?{version:'intent-v4',intent:mode==='wrong'?'REFINE':'SEARCH',secondary:'NONE',uncertain:false,fields:[]}:{version:'compose-v3',cards:final.cards.map(c=>({alias:c.alias,reason:'TOTAL'}))}
   const n=mode==='overrun'?9999:370
   return Response.json({model,choices:[{finish_reason:'stop',message:{role:'assistant',content:mode==='bad'?'[':JSON.stringify(content)}}],
     usage:mode==='unknown'?undefined:{prompt_tokens:n,completion_tokens:80,total_tokens:n+80}}, {headers,status:mode==='429'?429:200})
 }
 const open=(signed=seal(ticket),fn=rehearseCalibration,b=proof)=>fn(port,root,signed,publicKey,runtime,b,send)
 const call=(stage,data,b={})=>port.semantic(stage,data,new AbortController().signal,{id:'test',ownerId:'fake',revision:1,until:now+30000,guard:async()=>true,...b})
 return {root,send,port,ticket,proof,open,read,call,calls,dir}
}
test('calibration signature, profile, runtime, separation, exclusivity and crash',()=>{
 const {ticket,proof,open,dir,calls}=sample('auth')
 for(const change of [{mode:'LIVE'},{mode:'CALIBRATION'},{profile:'other'},{sha:'3'.repeat(40)},{bundle:digest(0)},{tree:'3'.repeat(40)},{payload:digest('other')},{revision:2},{maxTokens:7001},{paid:true},{expires:0},{verified:true}])assert.throws(()=>open(seal({...ticket,...change})))
 assert.throws(()=>open({ticket,signature:''}))
 assert.throws(()=>open(seal({...ticket,mode:'REHEARSAL',remainingRequests:2,remainingTokens:7000,verified:true}),rehearse),/B2/)
 assert.throws(()=>open({ticket,signature:'invalid'}))
 const denied={...proof,estimateRiskAccepted:false}
 assert.throws(()=>open(seal({...ticket,proof:digest(denied)}),rehearseCalibration,denied))
 assert.throws(()=>open(seal({...ticket,mode:'REHEARSAL'}),rehearse),/PREFLIGHT/)
 const close=open()
 assert.throws(()=>open(),/BUSY/)
 close()
 assert.throws(()=>open(),/ONE_USE/)
 assert.deepEqual(calls,[])
 const crash=sample('crash')
 mkdirSync(crash.dir)
 assert.throws(()=>crash.open(),/BUSY/)
})
for(const mode of ['ok','single','missing','invalid','ambiguous','low','zero','429','unknown','overrun','bad','wrong','stop','budget','uid','revision','private','duplicate','extra']){
 test('calibration '+mode,async()=>{
   const {open,port,read,call,calls,dir}=sample(mode)
   const close=open()
   try{
     const start=()=>call('planner',mode==='private'?{...input,text:'example@example.test'}:input,mode==='uid'?{ownerId:'other'}:mode==='revision'?{revision:2}:{})
     if(['uid','revision','private','429','unknown','overrun','bad','wrong','stop'].includes(mode))await assert.rejects(start())
     else{
       await start()
       const cards=structuredClone(final)
       if(mode==='duplicate')cards.cards[0].verified=['wifi','wifi']
       if(mode==='extra')cards.cards.push(cards.cards[0])
       if(mode==='ok')await call('final',cards)
       else await assert.rejects(call('final',cards))
     }
   }finally{close()}
   const files=readdirSync(dir)
   assert.equal(port.semantic,undefined)
   assert.ok(files.includes('closed')&&files.includes('STOP'))
   assert.equal(calls.length,mode==='ok'?2:['private','uid','revision'].includes(mode)?0:1)
   if(calls.length)assert.equal(read('planner.http').status,mode==='429'?429:200)
   if(['429','unknown','overrun','bad','wrong','stop'].includes(mode))assert.ok(files.includes('planner.unknown'))
   console.log('CAL-MOCK',JSON.stringify({mode,calls,receipts:files.filter(f=>f.includes('.')).map(f=>[f,read(f)])}))
 })
}

test('no operator mount on default flags',()=>{
 assert.notEqual(process.env.SL06_CALIBRATION,'true')
 assert.notEqual(process.env.AI_LIVE_ENABLED,'true')
 const port={}
 assert.throws(()=>attachAuthorizedSmoke(port),/OFF/)
 assert.throws(()=>attachCalibration(port),/CALIBRATION_OFF/)
 assert.equal(port.semantic,undefined)
})

// Same fixture and transport assertions, but never a real permit or provider.
import {localProposal,rehearseLocal,attachLocalCalibration} from '../../dist/evaluation/ai-admission.js'
const identity={...runtime,snapshot:digest('snapshot')}
function local(mode){
 const s=sample(mode)
 const permit=localProposal(identity,digest('approval'),digest('fake'),digest('test'),Date.now())
 const open=(get=()=>permit)=>rehearseLocal(s.port,s.root,get,identity,s.send)
 return {...s,permit,open}
}
test('local: exact protected approval, separation and no startup activation',()=>{
 const s=local('ok')
 assert.throws(()=>attachLocalCalibration(s.port))
 assert.throws(()=>s.open(()=>undefined))
 for(const change of [{id:digest(0)},{subject:digest('other')},{mode:'LIVE'},{independentOwner:true},{model:'other'},{expires:0},{sha:'0'.repeat(40)},{snapshot:digest('changed')},{maxTokens:7001},{payload:digest(0)},{approval:digest(1)},{paid:true},{signature:''}]){
   assert.throws(()=>s.open(()=>({...s.permit,...change})))
 }
 assert.throws(()=>s.open(()=>localProposal(identity,digest('old'),digest('fake'),digest('test'),Date.now()-301000)))
 assert.throws(()=>rehearseCalibration(s.port,s.root,{ticket:s.permit},publicKey,runtime,s.proof,s.send))
 assert.throws(()=>rehearse(s.port,s.root,{ticket:{...s.permit,mode:'LIVE'}},publicKey,runtime,s.proof,s.send))
 assert.deepEqual(s.calls,[])
 const close=s.open()
 assert.throws(()=>s.open(),/BUSY/)
 close()
 assert.throws(()=>s.open(),/ONE_USE/)
 const crash=local('crash')
 mkdirSync(crash.dir)
 assert.throws(()=>crash.open(),/BUSY/)
})
for(const mode of ['ok','missing','429','unknown','overrun','private','bad','stop','tamper','uid','revision','timeout']){
 test('local: '+mode,async()=>{
   const s=local(mode)
   const close=s.open()
   if(mode==='tamper')s.permit.id=digest('changed')
   const first=()=>s.call('planner',mode==='private'?{...input,text:'example@example.test'}:input,mode==='uid'?{ownerId:'other'}:mode==='revision'?{revision:2}:{})
   try{
     if(mode==='ok'||mode==='missing'){
       await first()
       if(mode==='ok')await s.call('final',final)
       else await assert.rejects(s.call('final',final))
     }else await assert.rejects(first())
   }finally{close()}
   assert.equal(s.port.semantic,undefined)
   assert.equal(s.calls.length,mode==='ok'?2:['tamper','uid','revision','private'].includes(mode)?0:1)
   const files=readdirSync(s.dir)
   assert.ok(files.includes('STOP')&&files.includes('closed'))
   if(['timeout','429','unknown','overrun','bad','stop'].includes(mode))assert.ok(files.includes('planner.unknown'))
   if(mode!=='tamper')assert.throws(()=>s.open())
 })
}

test('local: STOP before admission and signed boundary isolation',()=>{
 const s=local('ok')
 writeFileSync(join(s.root,'STOP'),'stop')
 assert.throws(()=>s.open(),{message:'STOP'})
 assert.deepEqual(s.calls,[])
 assert.equal(s.port.semantic,undefined)
 const signed=sample('ok')
 for(const mode of ['CALIBRATION_TEST','LIVE','CALIBRATION']){
   assert.throws(()=>signed.open({ticket:{...signed.ticket,mode}}))
 }
})
