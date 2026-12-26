import {Image,Text,View} from 'react-native'
import {createContext,type ReactNode,useContext} from 'react'
import {t} from '../../core/i18n/vi'
import {Action} from './Action'
import {s} from './styles'

/** What the shell shows at the right end of every app header. */
export const HeaderEnd=createContext<ReactNode>(null)
const logos={dark:require('../../../assets/logo.png'),light:require('../../../assets/logo-light.png')}
export function AppHeader({hero=false,title,children}:{hero?:boolean,title?:string,children?:ReactNode}){
  return <View style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:48}}>
    <Image accessibilityRole="image" accessibilityLabel="TraVi" source={hero?logos.light:logos.dark} style={{width:94,height:35,resizeMode:'contain'}}/>
    {!!title&&<Text accessibilityRole="header" style={[s.name,{flexShrink:1}]}>{title}</Text>}
    <View style={{marginLeft:'auto',flexDirection:'row',alignItems:'center',gap:4}}>{children}{useContext(HeaderEnd)}</View>
  </View>
}

export function StackHeader({title,back,busy=false}:{title:string,back:()=>void,busy?:boolean}){
  // The arrow sits in the corner, outside the page's own margin. Its touch area keeps its full size.
  return <View style={{flexDirection:'row',alignItems:'center',gap:2,marginLeft:-12,marginTop:-10}}>
    <Action title="" label={t('common.back')} icon="chevron-left" disabled={busy} onPress={back}/>
    <Text accessibilityRole="header" style={[s.title,{flex:1}]}>{title}</Text>
  </View>
}
