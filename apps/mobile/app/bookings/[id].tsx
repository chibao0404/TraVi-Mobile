import {useLocalSearchParams} from 'expo-router'
import Shell from '../../src/sl01/Shell'
export default function Route(){
  const {id}=useLocalSearchParams<{id?:string}>()
  return <Shell page="stays" flow="booking" resource={typeof id==='string'?id:undefined}/>
}
