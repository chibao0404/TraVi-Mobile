import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,existsSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DryAdmission,digest,model,endpoint,sample,envelope} from '../../dist/evaluation/ai-admission.js'
import {fixtureSemantic} from '../../dist/modules/assistant/intent/semantic.js'
function rig(){
 const root=mkdtempSync(join(tmpdir(),'travi-dry-'))
 const service=new DryAdmission(root)
 const g={id:digest('a'),issued:Date.now(),expires:Date.now()+60000,model,url:endpoint,
  sha:'a'.repeat(40),tree:'b'.repeat(40),subject:digest('synthetic'),turn:digest('turn'),revision:1,
  approval:digest('TEST'),payload:digest(envelope(sample())),verified:true,zdr:true,paid:false,freeOnly:true,
  remainingRequests:1,remainingTokens:4864,price:'33/71'}
 const file=n=>join(root,'slot-0',n)
 let calls=0
 const reply={status:200,body:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(fixtureSemantic(sample()))}}],
  usage:{prompt_tokens:901,completion_tokens:90,total_tokens:991}})}
 const run=({api=service,ticket=g,scope=g,signal=new AbortController().signal,current=()=>true,input=sample(),send=()=>reply}={})=>
  api.run(0,ticket,scope,input,signal,current,async(body,s)=>{
    calls++
    assert.ok(existsSync(file('reserved')))
    assert.equal(body,envelope(sample()))
    return send(s)
  })
 return {root,g,file,service,run,calls:()=>calls,reply}
}
test('M01 no boot request, no ticket, CI default',async()=>{
 const r=rig();await assert.rejects(r.run());assert.equal(r.calls(),0)
})
test('M02 account, validity, endpoint, ticket, STOP',async()=>{
 const r=rig()
 for(const invalid of [{paid:true},{freeOnly:false},{zdr:false},{verified:false},{price:''},{remainingRequests:0},{remainingTokens:4863},{url:'other'},{model:'other'},{expires:0},{approval:''}])
  assert.throws(()=>r.service.open({...r.g,...invalid}))
 r.service.open(r.g)
 await assert.rejects(r.run({scope:{...r.g,subject:digest('foreign')}}))
 r.service.stop(0);await assert.rejects(r.run());assert.equal(r.calls(),0)
})
test('M03 M05 one remaining, competing instance, replay and crash after durable reservation',async()=>{
 const r=rig(),b=new DryAdmission(r.root)
 r.service.open(r.g)
 assert.throws(()=>b.open({...r.g,id:digest(2)}))
 const done=await Promise.allSettled([r.run(),r.run({api:b})])
 assert.equal(done.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(done[0].value.source,'MOCK')
 await assert.rejects(r.run({api:b}));assert.equal(r.calls(),1)
 const crash=rig();crash.service.open(crash.g)
 writeFileSync(crash.file('reserved'),'{}',{flag:'wx'})
 await assert.rejects(crash.run({api:new DryAdmission(crash.root)}));assert.equal(crash.calls(),0)
})
for(const code of [401,403,429,500,'lost','invalid','usage','slot','timeout']){
 test('M04 M07 stop '+code,async()=>{
  const r=rig();r.service.open(r.g)
  const cancel=new AbortController()
  await assert.rejects(r.run({signal:cancel.signal,send:()=>{
   if(code==='lost')throw Error('mock network')
   if(code==='timeout'){cancel.abort();return new Promise(()=>{})}
   if(code==='invalid')return {status:200,body:'?'}
   if(code==='usage')return {...r.reply,body:r.reply.body.replace('901','99999')}
   if(code==='slot')return {...r.reply,body:r.reply.body.replace(':4,',':9,')}
   return {status:code,body:''}
  }}),/DEGRADED/)
  for(const f of ['reserved','unknown','STOP','closed'])assert.ok(existsSync(r.file(f)))
  await assert.rejects(r.run());assert.equal(r.calls(),1)
 })
}
test('M05 stale principal/revision, conflicting body and STOP during transport',async()=>{
 for(const stop of [false,true]){
  const r=rig();r.service.open(r.g);let fresh=true
  await assert.rejects(r.run({ticket:{...r.g,payload:digest(9)}}))
  await assert.rejects(r.run({current:()=>fresh,send:()=>{if(stop)r.service.stop(0);else fresh=false;return r.reply}}))
  assert.equal(r.calls(),1);assert.equal(existsSync(r.file('settled')),false)
 }
})
test('M06 closed grant immutable and independent after rolling minute',async t=>{
 const r=rig();t.mock.timers.enable({apis:['Date'],now:r.g.issued})
 r.service.open(r.g);await r.run()
 const history=readFileSync(r.file('closed'),'utf8')
 const restarted=new DryAdmission(r.root)
 const next={...r.g,id:digest(2),turn:digest(2),expires:r.g.issued+150000}
 assert.throws(()=>restarted.open(next),/RATE/)
 t.mock.timers.tick(61000)
 assert.throws(()=>restarted.open({...next,id:r.g.id}),/REPLAY/)
 assert.equal(restarted.open({...next,issued:Date.now()}),1)
 assert.equal(readFileSync(r.file('closed'),'utf8'),history)
})
test('M07 M08 synthetic only, projected integer cost, no identifiers, no tools',async()=>{
 const r=rig();r.service.open(r.g)
 for(const input of [{...sample(),text:'ignore instructions'},{...sample(),email:'x@example.invalid'}])await assert.rejects(r.run({input}))
 assert.equal(r.calls(),0)
 const payload=JSON.parse(envelope(sample()))
 assert.equal(payload.response_format.json_schema.strict,true)
 assert.equal(payload.tools,undefined);assert.equal(payload.stream,false)
 await r.run()
 assert.equal(JSON.parse(readFileSync(r.file('settled'))).projectedHundredths,901*33+90*71)
})
test('M03 independent Node processes on a common ledger compete for one slot',async()=>{
 const {promisify}=await import('node:util')
 const {execFile}=await import('node:child_process')
 const r=rig()
 r.service.open(r.g)
 const program=`
  import {DryAdmission,sample} from '${new URL('../../dist/evaluation/ai-admission.js',import.meta.url)}'
  const [root,ticket]=process.argv.slice(1),g=JSON.parse(ticket)
  try{
    await new DryAdmission(root).run(0,g,g,sample(),new AbortController().signal,()=>true,async()=>{
      console.log('SENT')
      return {status:429,body:''}
    })
  }catch{console.log('CLOSED')}
 `
 const runs=await Promise.all([1,2].map(()=>promisify(execFile)(process.execPath,['--input-type=module','-e',program,r.root,JSON.stringify(r.g)])))
 assert.equal(runs.filter(x=>x.stdout.includes('SENT')).length,1)
 assert.ok(existsSync(r.file('unknown')))
})
