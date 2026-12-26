import {StyleSheet} from 'react-native'
import {c} from '../../shared/ui/tokens'

export const weather={slate:'#536C73',mist:'#EEF3F2'}
export const w=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:8},
  spread:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
  card:{borderRadius:16,borderWidth:1,borderColor:c.divider,padding:14,gap:8,backgroundColor:c.surfaceSubtle},
  tile:{backgroundColor:weather.mist,borderRadius:12,width:40,height:40,alignItems:'center',justifyContent:'center'},
  small:{color:c.textSecondary,fontSize:14},
  rain:{fontSize:23,fontWeight:'700',color:weather.slate},
  line:{borderColor:c.divider,paddingVertical:12,gap:6},
  bar:{flex:1,height:5,borderRadius:3}
})
