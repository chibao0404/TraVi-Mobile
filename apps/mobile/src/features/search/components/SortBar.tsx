import {ScrollView,Text,View} from 'react-native'
import {memo} from 'react'
import {sorts} from '../../../domain/catalog'
import {Action} from '../../../shared/ui/Action'
import {s} from '../../../shared/ui/styles'

/** Sorting in one tap. The same choice also lives in the filter sheet. */
export const SortBar=memo(function SortBar({value,choose,inset,near=false}:{near?:boolean,value:string,choose:(sort:string)=>void,inset:number}){
  return <View style={{gap:4}}>
    <Text style={s.label}>Sắp xếp</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-inset}} contentContainerStyle={{paddingHorizontal:inset,gap:8}}>
      {sorts.map(([sort,name,icon])=>({sort,icon,title:near&&sort==='DISTANCE_ASC'?'Gần nơi bạn tìm nhất':name})).map(({sort,title,icon})=><Action key={sort} radio selected={sort===value} icon={icon} title={title} label={'Sắp xếp '+title} onPress={()=>{if(sort!==value)choose(sort)}}/>)}
    </ScrollView>
  </View>
})
