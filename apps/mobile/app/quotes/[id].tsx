import {useLocalSearchParams} from 'expo-router'
import Shell from '../../src/shell/Shell'
export default function Route(){
  const {id,previous}=useLocalSearchParams<{id?:string,previous?:string}>()
  return <Shell page="stays" flow="quote" previous={typeof previous==='string'?previous:undefined} resource={typeof id==='string'?id:undefined}/>
}
