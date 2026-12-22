import {useLocalSearchParams} from 'expo-router'
import Shell from '../../../src/sl01/Shell'
export default function Route(){
  const {id}=useLocalSearchParams<{id:string}>()
  return <Shell page="stays" stayId={typeof id==='string'?id:'invalid'} editing={false}/>
}
