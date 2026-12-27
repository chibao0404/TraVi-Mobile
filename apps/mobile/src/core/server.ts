import {Platform} from 'react-native'

// 10.0.2.2 is the computer as an Android emulator sees it. A phone on USB uses adb reverse and EXPO_PUBLIC_API_HOST=127.0.0.1.
// A release build made for the computer of the project keeps the local sign-in emulator and the live weather.
export const localServer=__DEV__||process.env.EXPO_PUBLIC_LOCAL_SERVER==='1'
export const host=process.env.EXPO_PUBLIC_API_HOST??(Platform.OS==='android'?'10.0.2.2':'127.0.0.1')
export const fixturePort=__DEV__&&process.env.EXPO_PUBLIC_SL06_FIXTURE==='1'?
  (process.env.EXPO_PUBLIC_SL06_ISOLATED==='2'?'3062':process.env.EXPO_PUBLIC_SL06_ISOLATED==='1'?'3061':'3060'):'3000'
export const origin='http://'+host+':'+fixturePort
/** Every catalog photo comes from the API. The version gives an edited photo a new address. */
export const imageSource=(id:string,version=1)=>({uri:origin+'/api/v1/images/'+id+'?v='+version})
