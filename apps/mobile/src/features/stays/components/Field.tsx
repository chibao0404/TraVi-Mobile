import {Text,TextInput,View} from 'react-native'
import {s} from '../../../shared/ui/styles'

export function Field({title,value,change,numeric=false}:{title:string,value:string,change:(v:string)=>void,numeric?:boolean}){
  return <View style={{gap:6}}><Text style={s.label}>{title}</Text>
    <TextInput accessibilityLabel={title} style={s.input} value={value} maxLength={80}
      keyboardType={numeric?'number-pad':'default'} onChangeText={change}/></View>
}
