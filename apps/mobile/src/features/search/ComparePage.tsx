import {Text} from 'react-native'
import {Action} from '../../shared/ui/Action'
import {ComparisonMatrix} from './components/ComparisonMatrix'
import {PageHeader,StayInfo} from './components/SearchParts'
import type {ExploreModel} from './useExplore'

export function ComparePage({model}:{model:ExploreModel}){
  const {busy,can,gate,go,ids,select,selected,stale}=model
  return <><PageHeader model={model}/><StayInfo model={model}/>
    {can&&<Action outline title={'Lưu '+ids.length+' phương án'} disabled={busy||stale} onPress={()=>gate('save',ids)}/>}
    {!can?<Text>Chọn thêm một phòng để so sánh</Text>:<ComparisonMatrix items={selected} choose={id=>go('room',id)} remove={select}/>}
    {can&&selected.map(item=><Action key={item.room.id} outline title={'Đặt ngay · '+item.room.name} disabled={busy||stale} onPress={()=>gate('quote',[item.room.id])}/>)}
  </>
}
