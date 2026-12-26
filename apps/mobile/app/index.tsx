import { Redirect } from 'expo-router'
export default function Entry(){
  if(__DEV__&&(process.env.EXPO_PUBLIC_SL00_IOS_CI==='1'||process.env.EXPO_PUBLIC_SL00_DIAGNOSTICS==='1')){
    const Diagnostic=require('../src/diagnostics/Diagnostic').default
    return <Diagnostic/>
  }
  return <Redirect href="/(tabs)/search"/>
}
