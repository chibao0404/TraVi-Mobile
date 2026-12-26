import {staysApi} from '../../data/stays.api'
import {store} from '../../data/store'

type Scope={uid:string,generation:number}
export async function queryList(scope:Scope){
  const response=await store.dispatch(staysApi.endpoints.list.initiate(scope,{subscribe:false,forceRefetch:true}))
  if(!response.data||response.error)throw Error((response.error as {code?:string})?.code??'invalid')
  return response.data
}
export async function queryDetail(scope:Scope,id:string){
  const response=await store.dispatch(staysApi.endpoints.detail.initiate({...scope,id},{subscribe:false,forceRefetch:true}))
  if(!response.data||response.error)throw Error((response.error as {code?:string})?.code??'invalid')
  return response.data
}
export const key=()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2).padEnd(12,'0')
export const cacheKey=(uid:string)=>'stays.v1.'+uid
export const message=(e:unknown)=>{
  switch((e as Error)?.message){
    case 'STAY_HAS_BOOKING':return 'Kỳ này có lịch sử đặt phòng nên không thể xóa.'
    case 'VERSION_STALE':case 'CONTEXT_STALE':return 'Dữ liệu đã thay đổi. Hãy tải lại trước khi sửa.'
    case 'ROOM_NOT_IN_RESULTS':case 'RESULT_SET_EXPIRED':return 'Kết quả đã hết hạn. Hãy tìm lại phòng.'
    case 'FORBIDDEN':case 'NOT_FOUND':return 'Kỳ lưu trú không còn khả dụng.'
    default:return 'Chưa nhận được xác nhận. Kiểm tra kết nối và thử lại.'
  }
}
