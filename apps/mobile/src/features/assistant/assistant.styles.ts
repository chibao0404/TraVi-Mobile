import {StyleSheet} from 'react-native'
import {c} from '../../shared/ui/tokens'

export const styles=StyleSheet.create({
 /** The conversation and its input live in one frame, apart from the search facts above it. */
 frame:{flex:1,marginHorizontal:12,marginTop:10,marginBottom:4,borderRadius:26,borderWidth:1,borderColor:c.divider,overflow:'hidden',backgroundColor:c.canvas},
 bubble:{alignSelf:'flex-end',maxWidth:'90%',backgroundColor:c.brandTint,borderRadius:18,padding:14},
 context:{padding:14,borderRadius:18,backgroundColor:c.surfaceSubtle,gap:5,minHeight:48},
 intro:{fontSize:20,fontWeight:'700',color:c.textPrimary},
 body:{fontSize:16,lineHeight:24,color:c.textPrimary},
 image:{width:80,height:78,borderRadius:12},
 line:{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'},
 send:{borderRadius:28,overflow:'hidden',minWidth:52,minHeight:52},
})
