import {Text} from 'react-native'
import {SheetHost} from '../../shared/search-form/Sheet'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {SalePage} from '../flash-sale/SalePage'
import {ComparePage} from './ComparePage'
import {Notice,PageHeader} from './components/SearchParts'
import {HotelPage} from './HotelPage'
import {ResultsPage} from './ResultsPage'
import {RoomPage} from './RoomPage'
import {StartPage} from './StartPage'
import {type ExploreProps,useExplore} from './useExplore'

/** Chooses the search page to show. Every page reads the same model. */
export function Explore(props:ExploreProps){
  const model=useExplore(props)
  const {active,cachedAt,find,form,go,host,hotel,owner,page,pending,refreshResults,reload,result,retry,stale,status,
    syncStatus}=model
  if(page==='start')return <StartPage model={model}/>
  if(page==='sale')return <><PageHeader model={model}/><Notice model={model}/>
    <SalePage busy={model.busy} inset={model.inset} start={model.saleSlot} open={model.onSuggestion}/><SheetHost control={host} pending={pending} owner={owner}/></>
  if(status==='loading'||refreshResults&&page==='results')return <><PageHeader model={model}/><Text accessibilityLiveRegion="polite">{page==='results'?'Đang tìm phòng…':'Đang tải thông tin…'}</Text></>
  if(status==='unavailable')return <><PageHeader model={model}/><Text>Phòng không còn phù hợp cho kỳ này</Text><Action title="Tìm lại" onPress={()=>void find(form)}/></>
  if(status==='error')return <><PageHeader model={model}/><Text style={s.bad}>Chưa tải được dữ liệu. Kiểm tra kết nối.</Text>
    {page==='hotel'&&hotel?.id===active?.room.hotelId&&hotel&&<Text>{hotel.name} · {hotel.address} · Dữ liệu đã lưu lúc {cachedAt}</Text>}
    <Action title="Thử lại" solid onPress={()=>page==='results'?void find(form):retry(reload+1)}/><SheetHost control={host} pending={pending} owner={owner}/></>
  if(stale||!result)return <><PageHeader model={model}/><Text style={s.name}>Cần kiểm tra lại ngày, giá và phòng đã chọn.</Text>
    <Action title="Sửa nhu cầu" onPress={()=>go('start')}/>
    {syncStatus!=='stale'&&<Action title="Tìm lại" solid onPress={()=>void find(form)}/>}<SheetHost control={host} pending={pending} owner={owner}/></>
  if(page==='results')return <ResultsPage model={model} result={result}/>
  if(page==='compare')return <ComparePage model={model}/>
  if(!active)return <><PageHeader model={model}/><Text>Phòng không còn phù hợp cho kỳ này</Text></>
  return page==='hotel'?<HotelPage model={model} active={active}/>:<RoomPage model={model} active={active}/>
}
