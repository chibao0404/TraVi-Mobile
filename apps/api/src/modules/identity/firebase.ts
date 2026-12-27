import {applicationDefault,getApps,initializeApp} from 'firebase-admin/app'
import {readFileSync} from 'node:fs'

export const emulator='127.0.0.1:9099'
/** True for the real Firebase project. Its service account must belong to the named project, and no emulator may be set:
 * the SDK would otherwise accept unsigned emulator tokens. */
export function cloudAuth(env:NodeJS.ProcessEnv){
  if(env.FIREBASE_AUTH_MODE!=='cloud'||env.FIREBASE_AUTH_EMULATOR_HOST!==undefined)return false
  const {FIREBASE_PROJECT_ID:project,GOOGLE_APPLICATION_CREDENTIALS:file}=env
  if(!project||project.startsWith('demo-')||!file)return false
  try{
    const account=JSON.parse(readFileSync(file,'utf8'))
    return account.type==='service_account'&&account.project_id===project
  }catch{return false}
}
/** The app that checks sign-ins, or undefined when neither the emulator nor a real project is set up. */
export function firebaseApp(env:NodeJS.ProcessEnv=process.env){
  const current=getApps().find(x=>x.name==='sl01')
  if(env.FIREBASE_AUTH_MODE==='cloud'){
    if(env.FIREBASE_AUTH_EMULATOR_HOST!==undefined)return
    return current??(cloudAuth(env)?initializeApp({projectId:env.FIREBASE_PROJECT_ID,credential:applicationDefault()},'sl01'):undefined)
  }
  if(env.FIREBASE_AUTH_EMULATOR_HOST===emulator)return current??initializeApp({projectId:'demo-ie307-sl00'},'sl01')
}
