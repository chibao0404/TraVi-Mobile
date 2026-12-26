import {useLocalSearchParams} from 'expo-router'
import Shell from '../../../src/shell/Shell'
export default function Route(){
  const {id}=useLocalSearchParams<{id:string}>()
  return <Shell page="stays" stayId={typeof id==='string'?id:'invalid'} editing={false}/>
}
