import {StyleSheet} from 'react-native'
import {c} from '../../shared/ui/tokens'

export const styles=StyleSheet.create({
 /** The conversation and its input live in one frame, apart from the search facts above it. */
 frame:{flex:1,marginHorizontal:12,marginTop:10,marginBottom:4,borderRadius:20,borderWidth:1,borderColor:c.divider,overflow:'hidden',backgroundColor:c.canvas},
 bubble:{alignSelf:'flex-end',maxWidth:'90%',backgroundColor:c.brandTint,borderRadius:18,padding:10},
 context:{padding:10,borderRadius:18,backgroundColor:c.surfaceSubtle,gap:5,minHeight:40},
 intro:{fontSize:17,fontWeight:'700',color:c.textPrimary},
 body:{fontSize:14,lineHeight:21,color:c.textPrimary},
 image:{width:64,height:62,borderRadius:12},
 line:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
 send:{borderRadius:24,overflow:'hidden',minWidth:42,minHeight:40},
})
