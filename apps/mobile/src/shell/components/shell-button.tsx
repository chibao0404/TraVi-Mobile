import {Pressable,Text} from 'react-native'
import {t} from '../../core/i18n/vi'
import {c} from '../../shared/ui/tokens'
import {styles} from '../shell.styles'

/** Plain text button of the shell. Every one of them waits while the shell is busy. */
export const shellButton=(busy:boolean)=>(label:string,press:()=>void,primary=false,disabled=false)=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled}
    onPress={press} style={({pressed})=>[styles.button,primary&&{backgroundColor:pressed?c.brandPressed:c.brand},
      (busy||disabled)&&{opacity:0.5}]}>
    <Text style={{textAlign:'center',color:primary?c.surface:c.brand,fontSize:14,fontWeight:'600'}}>{t(label)}</Text>
  </Pressable>
