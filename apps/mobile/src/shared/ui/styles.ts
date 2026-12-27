import {StyleSheet} from 'react-native'
import {c,font,g} from './tokens'

export const s=StyleSheet.create({
  action:{minWidth:g.controlHeight,minHeight:g.controlHeight,paddingHorizontal:9,paddingVertical:8,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,borderRadius:14},
  outline:{borderWidth:1,borderColor:c.controlBorder,borderRadius:20},
  solid:{backgroundColor:c.brand},chosen:{borderColor:c.brand},tint:{backgroundColor:c.brandTint,borderRadius:23},
  fill:{width:'100%',height:'100%',resizeMode:'cover'},
  photo:{width:'100%',aspectRatio:1.9,overflow:'hidden',borderRadius:20,backgroundColor:c.surfaceSubtle},
  row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,justifyContent:'space-between'},
  title:{fontSize:font.screenTitle.size,fontWeight:'700',color:c.textPrimary,letterSpacing:-.6},
  label:{fontSize:14,fontWeight:'600',color:c.textPrimary},
  name:{fontSize:font.roomTitle.size,fontWeight:'700',color:c.textPrimary},
  price:{fontSize:18,fontWeight:'700',color:c.textPrimary},
  note:{fontSize:13,lineHeight:19,color:c.textSecondary},
  bad:{color:c.danger,fontWeight:'600',fontSize:13},
  panel:{backgroundColor:c.canvas,borderWidth:1,borderColor:c.divider,borderRadius:18,padding:10,gap:6},
  line:{borderBottomWidth:1,borderColor:c.divider,paddingVertical:6},
  input:{borderWidth:1,borderColor:c.controlBorder,borderRadius:14,padding:9,minHeight:g.controlHeight,fontSize:14},
  dock:{paddingHorizontal:12,paddingVertical:8,borderTopWidth:1,borderColor:c.divider,backgroundColor:c.canvas,gap:4}
})
