import {Text,View} from 'react-native'
import {Action} from '../../shared/ui/Action'
import {ConfirmDialog} from '../../shared/ui/ConfirmDialog'
import {StackHeader} from '../../shared/ui/Headers'
import {s} from '../../shared/ui/styles'
import {StayDetail} from './components/StayDetail'
import {StayEditor} from './components/StayEditor'
import {StayList} from './components/StayList'
import {Summary} from './components/StaySummary'
import {useStayActions} from './useStayActions'
import {type StaysProps,useStays} from './useStays'

export function Stays(props:StaysProps){
  const model=useStays(props)
  const actions=useStayActions(model)
  const {back,busy,current,deleting,draft,error,exitScreen,leave,leaving,load,mode,mutate,offline,recover,recovery,
    route,stayId,valid}=model
  if(!valid())return <Text>Phiên đã thay đổi. Vui lòng đăng nhập lại.</Text>
  if(stayId&&!current)return <View style={{gap:12}}>
    <Text accessibilityRole="alert">{busy?'Đang mở kỳ lưu trú…':error||'Kỳ lưu trú không còn khả dụng.'}</Text>
    <Action title="Về danh sách" onPress={()=>route?.()}/>
    {!busy&&<Action title="Tải lại" onPress={()=>void load()}/>}
  </View>
  return <View style={{gap:14}}>
    {current&&<StackHeader title={mode==='edit'?'Sửa kỳ lưu trú':current.label} busy={busy} back={back}/>}
    {leaving&&<ConfirmDialog title="Rời màn hình sửa?" action="Rời màn hình" keep="Tiếp tục sửa" busy={busy} cancel={()=>leave(false)} confirm={exitScreen}>
      <Text style={s.note}>Thay đổi chưa lưu sẽ mất. Bản nháp đã lưu trên thiết bị vẫn được giữ.</Text>
    </ConfirmDialog>}
    {mode==='delete'&&current&&<ConfirmDialog title="Xóa kỳ đã lưu?" action="Xác nhận xóa" keep="Hủy"
      busy={busy} error={error} cancel={back} confirm={async()=>{
        if(deleting.current)return
        deleting.current=true
        try{await mutate('delete')}finally{deleting.current=false}
      }}>
      <Text style={s.label}>{current.label}</Text><Summary criteria={current.criteria}/>
      <Text style={s.note}>Thao tác này sẽ dừng theo dõi kỳ lưu trú và không thể hoàn tác.</Text>
    </ConfirmDialog>}
    {recovery&&!offline&&<Action outline title="Kiểm tra lần lưu chưa xác nhận" onPress={()=>recover?.()}/>}
    {!!offline&&<Text style={s.note}>Ngoại tuyến · {offline}. Chỉ sửa nháp trên thiết bị.</Text>}
    {!!error&&mode!=='delete'&&<Text accessibilityRole="alert" style={s.bad}>{error}</Text>}
    {busy&&<Text accessibilityLiveRegion="polite">Đang cập nhật…</Text>}
    {!current?<StayList model={model}/>:mode==='edit'&&draft?<StayEditor model={model}/>:<StayDetail model={model} actions={actions}/>}
  </View>
}
