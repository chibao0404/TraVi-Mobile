import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {cloudAuth,firebaseApp} from '../../dist/modules/identity/firebase.js'

test('the real project is used only with its own service account and no emulator',t=>{
  const folder=mkdtempSync(join(tmpdir(),'travi-')),file=join(folder,'account.json')
  t.after(()=>rmSync(folder,{recursive:true}))
  writeFileSync(file,JSON.stringify({type:'service_account',project_id:'travi-test'}))
  const env={FIREBASE_AUTH_MODE:'cloud',FIREBASE_PROJECT_ID:'travi-test',GOOGLE_APPLICATION_CREDENTIALS:file}
  assert.equal(cloudAuth(env),true)
  for(const change of [{FIREBASE_AUTH_MODE:undefined},{FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},{FIREBASE_PROJECT_ID:'other'},
    {FIREBASE_PROJECT_ID:'demo-x'},{GOOGLE_APPLICATION_CREDENTIALS:join(folder,'none.json')},{GOOGLE_APPLICATION_CREDENTIALS:undefined}]){
    assert.equal(cloudAuth({...env,...change}),false,JSON.stringify(change))
    assert.equal(firebaseApp({...env,...change}),undefined,JSON.stringify(change))
  }
  assert.equal(firebaseApp({FIREBASE_AUTH_EMULATOR_HOST:'example.com:9099'}),undefined)
})
