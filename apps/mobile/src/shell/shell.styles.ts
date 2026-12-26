import {Platform,StyleSheet} from 'react-native'
import {c,font,g} from '../shared/ui/tokens'

export const margin=Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android
export const styles=StyleSheet.create({
  end:{alignItems:'flex-end'},label:{fontWeight:'600',fontSize:16,lineHeight:23,color:c.textPrimary},
  root:{flex:1,backgroundColor:c.canvas},
  content:{padding:margin,gap:14,paddingBottom:32},
  title:{fontWeight:'700',fontSize:font.screenTitle.size,lineHeight:font.screenTitle.lineHeight,color:c.textPrimary},
  note:{color:c.textSecondary,fontSize:15,lineHeight:22},
  row:{flexDirection:'row',gap:12,flexWrap:'wrap'},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:12,minHeight:g.minimumTouchHeight,padding:10,fontSize:16,color:c.textPrimary},
  button:{minHeight:g.minimumTouchHeight,padding:12,borderRadius:14,justifyContent:'center'},
})
