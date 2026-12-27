import {getApp} from '@react-native-firebase/app'
import {connectAuthEmulator,createUserWithEmailAndPassword,EmailAuthProvider,getAuth,getIdToken,linkWithCredential,onAuthStateChanged,signInAnonymously,signInWithEmailAndPassword,signOut} from '@react-native-firebase/auth'
import * as Secure from 'expo-secure-store'
import * as Speech from 'expo-speech'
import {Platform} from 'react-native'
import {host,localServer,origin} from '../server'
import {type Port,Session,transport} from './session'

let configured=false
// Set when Metro bundles the app. The installed build must carry the google-services.json of the same project.
export const cloud=process.env.EXPO_PUBLIC_SL00_FIREBASE_MODE==='cloud'
function local(){
  if(cloud){
    if(getApp().options.projectId!==process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID)throw Error('fixture')
    return getAuth()
  }
  if(!localServer||getApp().options.projectId!=='demo-ie307-sl00')throw Error('fixture')
  const auth=getAuth()
  if(!configured){
    // The library turns 127.0.0.1 into 10.0.2.2, which only an Android emulator can reach. On a phone 0.0.0.0 is the
    // same loopback address, so adb reverse keeps working.
    connectAuthEmulator(auth,'http://'+(Platform.OS==='android'&&host==='127.0.0.1'?'0.0.0.0':host)+':9099')
    configured=true
  }
  return auth
}
export const port:Port={
  uid:()=>local().currentUser?.uid,
  async token(force){
    const user=local().currentUser
    if(!user)throw Error('expired')
    return getIdToken(user,force)
  },
  async auth(register,email,password){
    const sdk=local()
    if(!register)await signInWithEmailAndPassword(sdk,email,password)
    else if(sdk.currentUser?.isAnonymous){
      const uid=sdk.currentUser.uid
      await linkWithCredential(sdk.currentUser,EmailAuthProvider.credential(email,password))
      // The link response can still carry the anonymous provider. Require fresh password proof.
      const verified=await signInWithEmailAndPassword(sdk,email,password)
      if(verified.user.uid!==uid)throw Error('expired')
    }
    else await createUserWithEmailAndPassword(sdk,email,password)
  },
  async anonymous(){await signInAnonymously(local())},
  stop:()=>{void Speech.stop().catch(()=>{})},
  signOut:()=>signOut(local()),
  load:key=>Secure.getItemAsync(key),
  save:(key,value)=>value===null?Secure.deleteItemAsync(key):Secure.setItemAsync(key,value),
  async send(path,method,body,headers,signal){
    const control=new AbortController()
    const abort=()=>control.abort()
    const timer=setTimeout(abort,8000)
    signal.addEventListener('abort',abort)
    try{
      return await fetch(origin+'/api/v1/'+path,{method,body,
        headers:{'Content-Type':'application/json',...headers},signal:control.signal})
    }catch{
      // fetch rejects before an HTTP response exists. HTTP auth errors are handled in Session.
      throw Error(signal.aborted?'obsolete':'network')
    }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
  }
}
export const session=new Session(port)
let observing=false
/** `bound` runs once the account on this phone is known, before the first request. */
export async function hydrate(bound?:()=>Promise<void>){
  const sdk=local()
  if(await port.load('loggedOut'))await session.logout()
  await new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(()=>{unsubscribe();reject(Error('network'))},8000)
    const unsubscribe=onAuthStateChanged(sdk,()=>{clearTimeout(timer);resolve()})
  })
  await session.bind(sdk.currentUser?.uid)
  await bound?.()
  if(!observing){
    observing=true
    onAuthStateChanged(sdk,user=>{
      if((user?.uid??null)===(sdk.currentUser?.uid??null))void session.bind(user?.uid).catch(()=>{})
    })
  }
  if(sdk.currentUser){
    const uid=sdk.currentUser.uid
    try{await session.identify()}
    catch(error){
      if(sdk.currentUser?.uid!==uid||sdk.currentUser.isAnonymous||!transport(error))throw error
      const raw=await port.load('stays.v1.'+uid)
      if(!raw||sdk.currentUser?.uid!==uid)throw error
      session.privateCache.set('offlineOwner.'+uid,JSON.parse(raw).owner)
    }
  }
  else if(session.user)await session.clear()
  void session.detach().catch(()=>{})
}
