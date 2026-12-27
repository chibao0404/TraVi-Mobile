import {Image,Text,View} from 'react-native'
import {createContext,type ReactNode,useContext} from 'react'
import {t} from '../../core/i18n/vi'
import {Action} from './Action'
import {s} from './styles'
import {turnBack} from './turn'

/** What the shell shows at the right end of every app header. */
export const HeaderEnd=createContext<ReactNode>(null)
const logos={dark:require('../../../assets/logo.webp'),light:require('../../../assets/logo-light.webp')}
export function AppHeader({hero=false,title,children}:{hero?:boolean,title?:string,children?:ReactNode}){
  return <View style={{flexDirection:'row',alignItems:'center',gap:8,minHeight:40}}>
    <Image accessibilityRole="image" accessibilityLabel="TraVi" source={hero?logos.light:logos.dark} style={{width:78,height:29,resizeMode:'contain'}}/>
    {!!title&&<Text accessibilityRole="header" style={[s.name,{flexShrink:1}]}>{title}</Text>}
    <View style={{marginLeft:'auto',flexDirection:'row',alignItems:'center',gap:4}}>{children}{useContext(HeaderEnd)}</View>
  </View>
}

export function StackHeader({title,back,busy=false}:{title:string,back:()=>void,busy?:boolean}){
  // The arrow sits in the corner, outside the page's own margin. Its touch area keeps its full size.
  return <View style={{flexDirection:'row',alignItems:'center',gap:2,marginLeft:-10,marginTop:-8}}>
    <Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={()=>{turnBack();back()}}/>
    <Text accessibilityRole="header" style={[s.title,{flex:1}]}>{title}</Text>
  </View>
}
