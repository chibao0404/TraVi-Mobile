import {StyleSheet} from 'react-native'
import {c,font} from './tokens'

export const s=StyleSheet.create({
  action:{minWidth:48,minHeight:48,paddingHorizontal:12,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,borderRadius:14},
  outline:{borderWidth:1,borderColor:c.controlBorder,borderRadius:24},
  solid:{backgroundColor:c.brand},chosen:{borderColor:c.brand},tint:{backgroundColor:c.brandTint,borderRadius:23},
  fill:{width:'100%',height:'100%',resizeMode:'cover'},
  photo:{width:'100%',aspectRatio:1.55,overflow:'hidden',borderRadius:20,backgroundColor:c.surfaceSubtle},
  row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,justifyContent:'space-between'},
  title:{fontSize:font.screenTitle.size,fontWeight:'700',color:c.textPrimary,letterSpacing:-.6},
  label:{fontSize:16,fontWeight:'600',color:c.textPrimary},
  name:{fontSize:font.roomTitle.size,fontWeight:'700',color:c.textPrimary},
  price:{fontSize:22,fontWeight:'700',color:c.textPrimary},
  note:{fontSize:15,lineHeight:22,color:c.textSecondary},
  bad:{color:c.danger,fontWeight:'600',fontSize:15},
  panel:{backgroundColor:c.canvas,borderWidth:1,borderColor:c.divider,borderRadius:22,padding:14,gap:6},
  line:{borderBottomWidth:1,borderColor:c.divider,paddingVertical:6},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:14,padding:12,minHeight:48,fontSize:16},
  dock:{paddingHorizontal:16,paddingVertical:8,borderTopWidth:1,borderColor:c.divider,backgroundColor:c.canvas,gap:4}
})
