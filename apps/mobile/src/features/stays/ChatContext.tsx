import {Text,View} from 'react-native'
import {useState} from 'react'
import {session} from '../../core/session/native'
import {browse,search} from '../../data/slices'
import {store} from '../../data/store'
import {type Criteria,formOf,validateDraft} from '../../domain/criteria'
import {Action} from '../../shared/ui/Action'
import {s} from '../../shared/ui/styles'
import {Field} from './components/Field'
import {Summary} from './components/StaySummary'

function syncForm(criteria:Criteria){
  store.dispatch(search.actions.edit(formOf(criteria)))
  store.dispatch(search.actions.sync({context:session.context??null,status:'ready'}))
  store.dispatch(browse.actions.change({dirty:true}))
}
export function ChatContext({home}:{home:()=>void}){
  const [ctx,setCtx]=useState(session.context)
  const [budget,setBudget]=useState(String(ctx?.criteria.budgetTotalVnd??''))
  const [status,note]=useState(''),[pending,wait]=useState(false)
  const [compare,conflict]=useState(false)
  async function apply(){
    if(!ctx||pending)return
    if(ctx!==session.context){setCtx(session.context);conflict(true);note('Tiêu chí trên máy chủ đã thay đổi.');return}
    const result=validateDraft({...formOf(ctx.criteria),budgetTotalVnd:budget})
    if(!result.criteria){note('Kiểm tra ngân sách và ngày ở.');return}
    wait(true)
    try{
      await session.sync(result.criteria)
      syncForm(result.criteria)
      conflict(false);setCtx(session.context)
      note('Đã đồng bộ tiêu chí tìm phòng. Kỳ đã lưu chỉ đổi khi bạn xác nhận lưu.')
    }catch{
      conflict(ctx!==session.context);setCtx(session.context)
      note('Chưa đồng bộ. Kiểm tra tiêu chí mới nhất trước khi thử lại.')
    }finally{wait(false)}
  }
  return <View style={s.panel}>
    {ctx&&<>
      {compare&&<Text style={s.label}>Bản mới trên máy chủ</Text>}
      <Summary criteria={ctx.criteria}/>
      {compare&&<><Text style={s.label}>Bản nháp của bạn</Text>
        <Action outline title="Bỏ nháp, dùng bản máy chủ" onPress={()=>{
          setBudget(String(ctx.criteria.budgetTotalVnd??''));syncForm(ctx.criteria);conflict(false);note('')
        }}/></>}
      <Field numeric title="Ngân sách toàn kỳ (₫)" value={budget} change={setBudget}/>
      <Action solid title={pending?'Đang đồng bộ…':compare?'Áp lại ngân sách nháp':'Áp dụng cho tìm phòng'} disabled={pending} onPress={()=>void apply()}/>
      {!!status&&<Text accessibilityLiveRegion="polite" style={s.note}>{status}</Text>}
    </>}
    <Text style={s.note}>Trợ lý chưa hỗ trợ trò chuyện trực tiếp.</Text>
    <Action outline title="Sửa tiêu chí tìm phòng" onPress={()=>{store.dispatch(browse.actions.clear());home()}}/>
  </View>
}
