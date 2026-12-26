import {attachAuthorizedSmoke,rehearse,MockSession,digest,model,endpoint,dryProfile} from '../../dist/evaluation/ai-admission.js'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {sign,generateKeyPairSync} from 'node:crypto'
import {mkdirSync,writeFileSync,mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const sandbox=()=>mkdtempSync(join(tmpdir(),'sl06-wire-'))
import {execFileSync} from 'node:child_process'
const [sha,tree]=execFileSync('git',['rev-parse','HEAD','HEAD^{tree}'],{encoding:'utf8'}).trim().split(/\s+/)
const runtime={sha,tree}
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const seal=ticket=>({ticket,signature:sign(null,Buffer.from(JSON.stringify(ticket)),privateKey).toString('base64')})
const grant=(subject,turn,input)=>({mode:'MOCK',maxAttempts:2,maxTokens:8000,profile:'intent-v4/compose-v3',
 ...runtime,id:digest(turn),approval:dryProfile,subject:digest(subject),turn:digest(turn),revision:1,
 payload:digest(input),issued:Date.now(),expires:Date.now()+30000,model,url:endpoint,
 verified:true,zdr:true,paid:false,freeOnly:true,remainingRequests:2,remainingTokens:8000,price:'33/71'})
const makeInput=(criteria,text)=>({version:'plan-context-v3',today:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()),
 timezone:'Asia/Ho_Chi_Minh',scope:'N',criteria:{arrival:criteria.checkIn,departure:criteria.checkOut,guests:criteria.guests,total:criteria.budgetTotalVnd,
 sort:criteria.sort,mandatory:[],preferences:[]},parent:null,recent:[],aliases:[],text})
const delay=ms=>new Promise(r=>setTimeout(r,ms))
const answer={version:'intent-v4',intent:'SEARCH',fields:[],uncertain:false,secondary:'NONE'}
const json=(content,mode)=>new Response(JSON.stringify({model,choices:[{finish_reason:mode==='truncate'?'length':'stop',message:{
 role:'assistant',content:mode==='malformed'?'{':JSON.stringify(content),...mode==='refusal'?{refusal:'declined'}:{}}}],
 usage:{prompt_tokens:370,completion_tokens:80,total_tokens:mode==='usage'?451:450}}),
 {status:mode==='429'?429:200,headers:{'content-type':'application/json'}})
const verifiedProof=()=>({project:'TraVi-Mobile-Dev',validUntil:Date.now()+60000,quotaReset:Date.now()+60000,
 requests:2,tokens:8000,freeOnly:true,hardStopMicroUsd:0,zdr:true,entitled:true,credentialScoped:true,tokenBoundVerified:true})
const smoke=(g,run,b)=>({...g,mode:'REHEARSAL',project:b.project,scope:'SYNTHETIC_N',paidCapMicroUsd:0,
 bundle:run.bundle,ownerApproval:digest('synthetic only'),proof:digest(b)})
export async function wireTests({t,app,setup,criteria,make,api,turn}){
 const port=app.get(FixtureModel)
 assert.equal(port.semantic,undefined)
 for(const mode of ['ok','429','refusal','truncate','short','malformed','usage','cap','stop','timeout','clarify','principal','payload']){
   await t.test('Q26-Q30 normal HTTP to pinned SDK mock '+mode,async()=>{
     const root=sandbox(),dir=join(root,'slot-0')
     const u=await setup()
     const b={...make('Còn chỗ nào để nghỉ qua đêm?'),contextId:u.context.id}
     const input=makeInput(criteria,b.text)
     const g=grant(u.token,b.turnId,input)
     if(mode==='principal')g.subject=digest('other')
     if(mode==='payload')g.payload=digest({})
     if(mode==='short')g.maxAttempts=1
     if(mode==='cap')g.maxTokens=4864
     if(mode==='timeout')g.expires=Date.now()+1200
     const calls=[]
     const wire=async(url,body,signal)=>{
       const stage=calls.length?'final':'planner'
       const req=JSON.parse(body),data=JSON.parse(req.messages[1].content)
       const receipt=JSON.parse(readFileSync(join(dir,stage+'.reserved'),'utf8'))
       calls.push({stage,wire:digest(body),schema:req.response_format.json_schema.name,bytes:Buffer.byteLength(body),reserved:receipt.total})
       assert.equal(url,endpoint);assert.equal(req.model,model);assert.equal(receipt.wire,digest(body))
       assert.equal(req.stream,false);assert.equal(req.tools,undefined)
       assert.equal(req.response_format.json_schema.strict,true)
       assert.equal(req.max_completion_tokens,stage==='planner'?768:1024)
       assert.ok(!body.includes(u.token)&&!body.includes(u.context.id)&&!body.includes(b.turnId))
       if(stage==='planner')assert.deepEqual(data,{text:input.text,readOnly:{today:input.today,timezone:input.timezone,scope:input.scope,
         hasDates:!!(input.criteria.arrival&&input.criteria.departure),hasGuests:input.criteria.guests!=null,hasBudget:input.criteria.total!=null,aliases:[]}})
       if(mode==='stop')session.stop()
       if(['stop','timeout'].includes(mode))await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
       return json(mode==='clarify'?{...answer,intent:'CLARIFY'}:stage==='planner'?answer:{version:'compose-v3',cards:data.cards.map(c=>({alias:c.alias,reason:'TOTAL'}))},mode)
     }
     const signed=seal(g),session=new MockSession(root,signed,publicKey,runtime,wire)
     assert.throws(()=>new MockSession(root,signed,publicKey,runtime,wire),/BUSY/)
     const old=port.semantic
     try{
       port.semantic=session.bind()
       await api(turn,'POST',b,u.token,202)
       const row=await u.read(b.turnId)
       const count=calls.length
       await api(turn,'POST',b,u.token,202)
       await delay(30)
       const files=readdirSync(dir)
       console.log('WIRE-MOCK',JSON.stringify({mode,runtime,calls,files,status:row.response.status,external:0}))
       assert.equal(calls.length,count)
       assert.ok(files.includes('STOP')&&files.includes('closed'))
       assert.equal(count,mode==='ok'?2:['principal','payload'].includes(mode)?0:1)
       if(mode==='ok'){
         assert.equal(row.response.status,'ANSWER')
         assert.deepEqual(row.response.roomCards.map(x=>x.price.totalVnd),[1600000,1800000,2200000])
         assert.ok(files.includes('final.settled'))
       }else if(mode==='clarify'){
         assert.equal(row.response.status,'NEEDS_INPUT')
         assert.deepEqual(row.response.actions,[])
         assert.ok(files.includes('planner.settled'))
       }else{
         assert.equal(row.response.status,'DEGRADED')
         assert.deepEqual(row.response.actions,[])
         if(count===1&&!['cap','short'].includes(mode))assert.ok(files.includes('planner.unknown'))
       }
       assert.throws(()=>new MockSession(root,signed,publicKey,runtime,wire),/EXPIRED|REPLAY/)
     }finally{port.semantic=old;session.close()}
   })
 }
 await t.test('Q28 bad signature, pin, quota, crash and concurrent reservations',async()=>{
   const input=makeInput(criteria,'Tìm phòng'),root=sandbox()
   const g=grant('mock','turn',input)
   const ticket=seal(g)
   let attempts=0
   const wire=async()=>{attempts++;await delay(100);return json(answer,'ok')}
   const open=(s)=>new MockSession(root,s,publicKey,runtime,wire)
   for(const wrong of [{model:'other'},{sha:'1'.repeat(40)},{tree:'2'.repeat(40)},{maxAttempts:3},{paid:true},{remainingTokens:5},{expires:Date.now()-1},{zdr:false},{url:'http://invalid'}]){
     assert.throws(()=>open(seal({...g,...wrong})))
   }
   assert.throws(()=>open({...ticket,signature:''}),/SIGNATURE/)
   assert.equal(readdirSync(root).length,0)
   const session=open(ticket)
   const signal=new AbortController().signal,binding={id:'turn',ownerId:'mock',revision:1,until:Date.now()+20000,guard:async()=>true}
   const call=()=>session.dispatch('planner',input,signal,binding)
   const first=call();first.catch(()=>{})
   await delay(25)
   assert.throws(()=>open(seal(grant('mock','turn-2',input))),/BUSY/)
   const status=await Promise.allSettled([first,call()])
   assert.equal(attempts,1);assert.ok(status.every(x=>x.status==='rejected'))
   assert.ok(readdirSync(join(root,'slot-0')).includes('planner.unknown'))
   assert.throws(()=>open(ticket),/REPLAY/)
 })
 await t.test('112-T05 deny untrusted, stale, private or over-budget before send',async()=>{
   assert.notEqual(process.env.AI_LIVE_ENABLED,'true')
   assert.throws(()=>attachAuthorizedSmoke(port),/OFF/)
   const root=sandbox(),dir=join(root,'rehearsal')
   mkdirSync(dir)
   const input=makeInput(criteria,'Tìm phòng'),run={...runtime,bundle:digest('test build')}
   const proof=verifiedProof()
   const ticket=smoke(grant('principal','turn',input),run,proof)
   let sends=0,denied=0
   const fake=async()=>{sends++;throw Error('unexpected')}
   const open=(approval,b=proof,key=publicKey)=>rehearse(port,root,approval,key,run,b,fake)
   for(const wrong of [{sha:'0'.repeat(40)},{tree:'f'.repeat(40)},{bundle:digest('wrong')},{scope:'Y'},{project:'other'},
      {mode:'MOCK'},{mode:'LIVE'},{ownerApproval:''},{paidCapMicroUsd:1},{expires:Date.now()-10},{maxAttempts:0},
      {remainingRequests:0},{remainingTokens:2},{zdr:false},{model:'other'},{paid:true}]){
     assert.throws(()=>open(seal({...ticket,...wrong})));denied++
   }
   for(const change of [{entitled:false},{tokenBoundVerified:false},{credentialScoped:false},{hardStopMicroUsd:1},
     {freeOnly:false},{zdr:false},{requests:1},{tokens:4000},{validUntil:Date.now()},{quotaReset:Date.now()}]){
     const b={...proof,...change}
     assert.throws(()=>open(seal({...ticket,proof:digest(b)}),b));denied++
   }
   assert.throws(()=>open({ticket,signature:''}),/SIGNATURE/)
   assert.throws(()=>open(seal(ticket),proof,generateKeyPairSync('ed25519').publicKey),/SIGNATURE/)
   assert.throws(()=>open(seal(ticket),{}))
   assert.equal(port.semantic,undefined)
   assert.deepEqual(readdirSync(dir),[])
   const privateInput={...input,text:'example@example.test'}
   const close=open(seal({...ticket,payload:digest(privateInput)}))
   try{
     await assert.rejects(port.semantic('planner',privateInput,new AbortController().signal,
       {id:'turn',ownerId:'principal',revision:1,until:Date.now()+5000,guard:async()=>true}))
   }finally{close()}
   assert.equal(sends,0)
   assert.deepEqual(readdirSync(join(dir,'slot-0')).sort(),['STOP','closed','grant'])
   console.log('112-T05 DENY',JSON.stringify({denied,unsigned:true,untrusted:true,noProof:true,privateDenied:true,sends}))
 })
 for(const mode of ['ok','stop','429','cap','private','principal','again']){
   await t.test('112-T05 API guarded fake wire '+mode,async()=>{
     const root=sandbox(),dir=join(root,'rehearsal','slot-0')
     mkdirSync(join(root,'rehearsal'))
     const u=await setup()
     const b={...make(mode==='private'?'example@example.test':'Còn chốn nào cho mình nghỉ chân?'),contextId:u.context.id}
     const input=makeInput(criteria,b.text)
     const run={...runtime,bundle:digest('test build')},proof=verifiedProof()
     const ticket=smoke(grant(mode==='principal'?'other':u.token,b.turnId,input),run,proof)
     if(mode==='cap')ticket.maxTokens=4864
     const calls=[]
     const send=async(url,init)=>{
       const stage=calls.length?'final':'planner'
       const req=JSON.parse(init.body),data=JSON.parse(req.messages[1].content)
       const reserve=JSON.parse(readFileSync(join(dir,stage+'.reserved'),'utf8'))
       calls.push({stage,hash:digest(init.body),reserve:reserve.total})
       assert.equal(url,endpoint);assert.equal(init.method,'POST');assert.equal(init.redirect,'error')
       assert.equal(init.headers.Authorization,'Bearer test-only')
       assert.equal(reserve.wire,digest(init.body));assert.equal(req.model,model)
       assert.equal(req.tools,undefined);assert.equal(req.stream,false)
       assert.equal(req.response_format.json_schema.strict,true)
       assert.ok(!init.body.includes(u.token)&&!init.body.includes(b.turnId)&&!init.body.includes(b.contextId))
       if(stage==='planner')assert.deepEqual(data,{text:input.text,readOnly:{today:input.today,timezone:input.timezone,scope:input.scope,
         hasDates:!!(input.criteria.arrival&&input.criteria.departure),hasGuests:input.criteria.guests!=null,hasBudget:input.criteria.total!=null,aliases:[]}})
       if(mode==='stop')writeFileSync(join(root,'STOP'),'stop',{flag:'wx'})
       return json(stage==='planner'?answer:{version:'compose-v3',cards:data.cards.map(c=>({alias:c.alias,reason:'TOTAL'}))},mode)
     }
     const detach=rehearse(port,root,seal(ticket),publicKey,run,proof,send)
     try{
       await api(turn,'POST',b,u.token,202)
       const row=await u.read(b.turnId)
       await api(turn,'POST',b,u.token,202)
       await delay(30)
       const files=readdirSync(dir)
       console.log('112-T05 API',JSON.stringify({runtime,mode,status:row.response.status,calls,files,external:0}))
       const success=mode==='ok'||mode==='again'
       assert.equal(calls.length,success?2:['principal','private'].includes(mode)?0:1)
       assert.ok(files.includes('closed')&&files.includes('STOP'))
       if(success){
         assert.ok(files.includes('final.settled'))
         assert.equal(row.response.status,'ANSWER')
         assert.deepEqual(row.response.roomCards.map(c=>c.price.totalVnd),[1600000,1800000,2200000])
       }else{
         assert.deepEqual(row.response.actions,[])
         assert.deepEqual(row.response.roomCards,[])
         if(['stop','429'].includes(mode))assert.ok(files.includes('planner.unknown'))
       }
     }finally{detach()}
     assert.equal(port.semantic,undefined)
   })
 }
}
