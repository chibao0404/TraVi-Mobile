import {port} from '../src/core/session/native'
const mockAuth={currentUser:{uid:'guest',isAnonymous:true}}
const mockLink=jest.fn()
const mockSignIn=jest.fn()
const mockConnect=jest.fn()
let mockProject='demo-ie307-sl00'
jest.mock('@react-native-firebase/app',()=>({getApp:()=>({options:{projectId:mockProject}})}))
jest.mock('@react-native-firebase/auth',()=>({
  getAuth:()=>mockAuth,connectAuthEmulator:(...args:unknown[])=>mockConnect(...args),
  EmailAuthProvider:{credential:()=>({providerId:'password'})},
  linkWithCredential:()=>mockLink(),signInWithEmailAndPassword:()=>mockSignIn()
}))
jest.mock('expo-secure-store',()=>({}))
jest.mock('expo-speech',()=>({stop:async()=>{}}))

test('fail closed before connecting a non-fixture project',async()=>{
  mockProject='unexpected'
  await expect(port.auth(false,'','')).rejects.toThrow('fixture')
  expect(mockConnect).not.toHaveBeenCalled()
  expect(mockSignIn).not.toHaveBeenCalled()
  mockProject='demo-ie307-sl00'
})
test('link requires fresh sign-in proof for the same UID',async()=>{
  mockSignIn.mockResolvedValueOnce({user:{uid:'guest'}})
  await port.auth(true,'','')
  expect(mockConnect).toHaveBeenCalledTimes(1)
  expect(mockLink.mock.invocationCallOrder[0]).toBeLessThan(mockSignIn.mock.invocationCallOrder[0])
  mockSignIn.mockResolvedValueOnce({user:{uid:'other'}})
  await expect(port.auth(true,'','')).rejects.toThrow('expired')
})
test('F01 native transport maps rejected fetch but preserves HTTP status for auth',async()=>{
  const control=new AbortController()
  const request=()=>port.send('stays','GET',undefined,{},control.signal)
  const fetchMock=jest.spyOn(global,'fetch')
  try{
    fetchMock.mockRejectedValueOnce(Error('native network unavailable'))
    await expect(request()).rejects.toThrow('network')
    fetchMock.mockResolvedValueOnce({status:401} as Response)
    await expect(request()).resolves.toMatchObject({status:401})
  }finally{fetchMock.mockRestore()}
})
