import {bookings} from '../src/data/bookings.api'
import React from 'react'
import {act,render,fireEvent,screen,waitFor,within} from '@testing-library/react-native'
import {store} from '../src/data/store'
import {catalog} from '../src/data/locations.api'
import {comparison,search,browse} from '../src/data/slices'
afterEach(()=>{store.dispatch(browse.actions.clear());store.dispatch(catalog.util.resetApiState());store.dispatch(bookings.util.resetApiState());store.dispatch(search.actions.reset());store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}));store.dispatch(comparison.actions.remember(null))})
import Screen from '../src/shell/Shell'
import {TabBar} from '../src/shell/TabBar'
// The root layout draws the bar next to the active route.
const Shell=(props:React.ComponentProps<typeof Screen>)=><><Screen {...props}/><TabBar/></>
import {session} from '../src/core/session/native'
import {moved} from '../src/shared/ui/scroll-watch'

jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
const mockRooms=['Phòng Gỗ','Phòng Sáng','Phòng Vườn','Phòng Đơn'].map((name,i)=>({
  name,id:'eba17cc8-d7f3-5907-9851-51972117b50'+i,hotelId:'31344ad8-ab42-52d0-bfd2-98576ad88e5f',
  description:null,active:true,capacity:i===3?1:2,version:1,images:[],attributes:[],
  policy:{id:'0fcef5f4-e210-5f7c-9ed8-a052fd0eba83',version:1,summary:'Chính sách mẫu'}
}))
function mockResult(){
  const criteria=session.context!.criteria
  return {criteria,contextRevision:1,resultSetId:'455edb93-60f6-4ede-a098-7737a6725430',
    expiresAt:new Date(Date.now()+300000).toISOString(),nextCursor:null,items:mockRooms.map((room,i)=>({
      room,hotelName:'Mẫu',availabilityCheckedAt:new Date().toISOString(),matched:[],unmatched:[],unknown:['desk'],
      price:{currency:'VND',includesTaxAndFees:'YES',totalVnd:2*(i+1),nights:[{date:criteria.checkIn,totalVnd:i+1},{date:'2090-06-26',totalVnd:i+1}]}
    }))}
}
beforeEach(()=>{
  jest.clearAllMocks()
  moved({y:0,view:0,content:0})
  session.context=undefined
  jest.mocked(session.sync).mockImplementation(async criteria=>{
    session.context={id:'context',revision:1,criteria,scope:require('../src/core/session/session').blankScope}
  })
})
const edit=(value:object)=>act(async()=>{store.dispatch(search.actions.edit({...store.getState().search.localDraft,...value}))})
async function openResults(count=4){
  await edit({checkIn:'2090-06-25',checkOut:'2090-06-27',guests:'1'})
  await act(async()=>{fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))})
  expect(screen.getByText(new RegExp(count+"\\+? phòng"))).toBeTruthy()
}
jest.mock('socket.io-client',()=>({io:()=>({on(){return this},disconnect(){}})}))
const replace=jest.fn()
jest.mock('expo-router',()=>({useRouter:()=>({replace:mockRoute,push:mockRoute})}))
function mockRoute(url:string){replace(url)}
jest.mock('../src/core/session/native',()=>({
  hydrate:jest.fn(async()=>{}),
  session:{privateCache:new Map(),generation:0,clear:jest.fn(),request:jest.fn(async()=>mockResult()),port:{uid:()=> 'fixture',signOut:async()=>{},send:async(path:string)=>({ok:true,json:async()=>({data:path.startsWith('rooms/')?mockRooms.find(r=>path.endsWith(r.id)):path.startsWith('hotels/')?{
    id:mockRooms[0].hotelId,name:'Cơ sở mẫu',description:null,address:'Đà Lạt',location:{label:'Đà Lạt'},
    checkInTime:'14:00',checkOutTime:'12:00',roomIds:mockRooms.slice(0,2).map(room=>room.id)
  }:{items:[{id:'139b691a-1e30-5734-83cf-32e30503cf14',label:'Đà Lạt',timezone:'Asia/Ho_Chi_Minh'}],nextCursor:null}})})},
    logout:jest.fn(async()=>true),sync:jest.fn(async()=>{}),login:jest.fn(async()=>{}),detach:jest.fn(async()=>true),savePrivate:jest.fn(async()=>{})}
}))
jest.mock('expo-notifications',()=>({__esModule:true,getPermissionsAsync:async()=>({granted:false,status:'undetermined'})}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View,useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))

test('public shell → one selection → gate → Back → registration preserves the draft',async()=>{
  const view=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  await openResults()
  fireEvent.press(screen.getByLabelText('Phòng Gỗ'))
  await act(async()=>{fireEvent.press(screen.getByLabelText('Mở Phòng Gỗ'))})
  fireEvent.press(screen.getByText('Lưu kỳ nghỉ'))
  expect(await screen.findByText('Đăng nhập để tiếp tục')).toBeTruthy()
  fireEvent.press(screen.getByText('Tiếp tục xem'))
  fireEvent.press(screen.getByLabelText('Quay lại'))
  expect(screen.getByLabelText('Phòng Gỗ').props.accessibilityState.checked).toBe(true)
  await act(async()=>{fireEvent.press(screen.getByLabelText('Mở Phòng Gỗ'))})
  fireEvent.press(screen.getByText('Lưu kỳ nghỉ'))
  fireEvent.press(await screen.findByText('Đăng nhập'))
  expect(replace).toHaveBeenCalledWith('/auth/login')
  view.unmount()
  const signIn=render(<Shell auth="login"/>)
  expect(screen.getByText(/cần tài khoản để lưu/)).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Email'),'guest@example.test')
  fireEvent.press(screen.getByText('Tạo tài khoản'))
  expect(replace).toHaveBeenCalledWith('/auth/register')
  signIn.unmount()
  render(<Shell auth='new'/>)
  expect(screen.getByLabelText('Email').props.value).toBe('guest@example.test')
  const value=String(Date.now())
  fireEvent.changeText(screen.getByLabelText('Mật khẩu'),value)
  fireEvent.press(screen.getByLabelText('Hiện mật khẩu'))
  expect(screen.getByLabelText('Mật khẩu').props.secureTextEntry).toBe(false)
  fireEvent.press(screen.getByLabelText('Ẩn mật khẩu'))
  expect(screen.getByLabelText('Mật khẩu').props.secureTextEntry).toBe(true)
  fireEvent.press(screen.getByRole('button',{name:'Tạo tài khoản'}))
  expect(screen.getByText(/xác nhận chưa khớp/)).toBeTruthy()
  expect(session.login).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'),value)
  fireEvent.press(screen.getByRole('button',{name:'Tạo tài khoản'}))
  await waitFor(()=>expect(session.login).toHaveBeenCalledWith(true,'guest@example.test',expect.any(String),expect.objectContaining({guests:1})))
  expect(replace).toHaveBeenLastCalledWith('/onboarding')
})

test.each([0,1,2,3])('Back preserves %i selections across a return from account',async count=>{
  const view=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  await openResults()
  const rooms=['Phòng Gỗ','Phòng Sáng','Phòng Vườn'].slice(0,count)
  for(const room of rooms)fireEvent.press(screen.getByLabelText(room))
  fireEvent.press(screen.getByLabelText('Quay lại'))
  fireEvent.press(screen.getByText('Tài khoản'))
  expect(replace).toHaveBeenCalledWith('/account')
  view.unmount()
  const account=render(<Shell page="account"/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  expect(screen.getByRole('tab',{name:'Tài khoản',selected:true})).toBeTruthy()
  fireEvent.press(screen.getByRole('tab',{name:'Tìm phòng'}))
  expect(replace).toHaveBeenCalledWith('/(tabs)/search')
  account.unmount()
  render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  // The start page no longer links back to old results. The selection itself must survive.
  expect(store.getState().comparison.ids).toHaveLength(count)
  expect(screen.queryByText('Xem lại kết quả')).toBeNull()
})

test('invalid email remains on the form without contacting Firebase',async()=>{
  jest.clearAllMocks()
  render(<Shell auth="login"/>)
  fireEvent.changeText(screen.getByLabelText('Email'),'invalid')
  fireEvent.press(screen.getByRole('button',{name:'Đăng nhập'}))
  expect(await screen.findByText(/Kiểm tra email/)).toBeTruthy()
  expect(session.login).not.toHaveBeenCalled()
})

const publicDraft={checkIn:'2090-06-25',checkOut:'2090-06-27',guests:'4',budgetTotalVnd:'1800000'}
test.each(['login','new'] as const)('direct %s sends the edited guest criteria',async mode=>{
  const home=render(<Shell/>)
  await act(async()=>{})
  await edit(publicDraft)
  await act(async()=>{fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))})
  const guest=jest.mocked(session.sync).mock.calls.at(-1)?.[0]
  expect(guest?.guests).toBe(4)
  fireEvent.press(screen.getByLabelText('Quay lại'))
  fireEvent.press(screen.getByText('Tài khoản'))
  home.unmount()
  const account=render(<Shell page="account"/>)
  await act(async()=>{})
  fireEvent.press(screen.getByText('Đăng nhập'))
  account.unmount()
  await authenticate(mode)
  expect(jest.mocked(session.login).mock.calls.at(-1)?.[3]).toEqual(guest)
  expect(replace).toHaveBeenLastCalledWith(mode==='new'?'/onboarding':'/account')
})
async function authenticate(mode:'login'|'new'){
  render(<Shell auth={mode}/>)
  const value=String(Date.now())
  fireEvent.changeText(screen.getByLabelText('Email'),'fixture@example.test')
  fireEvent.changeText(screen.getByLabelText('Mật khẩu'),value)
  if(mode==='new')fireEvent.changeText(screen.getByLabelText('Xác nhận mật khẩu'),value)
  await act(async()=>{fireEvent.press(screen.getByRole('button',{name:mode==='new'?'Tạo tài khoản':'Đăng nhập'}))})
}
test('invalid direct draft authenticates without submitting or replacing the draft',async()=>{
  store.dispatch(search.actions.edit({...publicDraft,checkIn:'2025-02-30'}))
  await authenticate('login')
  expect(jest.mocked(session.login).mock.calls.at(-1)?.[3]).toBeNull()
  expect(store.getState().search.localDraft.checkIn).toBe('2025-02-30')
  expect(replace).toHaveBeenLastCalledWith('/(tabs)/search')
})
test('field errors clear individually and offline save retains draft for retry',async()=>{
  const sync=jest.mocked(session.sync)
  sync.mockClear()
  store.dispatch(search.actions.edit({...publicDraft,checkIn:'2000-02-01',guests:'21'}))
  render(<Shell/>)
  await act(async()=>{})
  expect(screen.queryByLabelText('Số khách')).toBeNull()
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  const save=()=>act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  await save()
  expect(screen.getByText(/không được trong quá khứ/)).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Nhận phòng'),publicDraft.checkIn)
  expect(screen.queryByText(/không được trong quá khứ/)).toBeNull()
  expect(screen.getByText(/từ 1 đến 20/)).toBeTruthy()
  expect(sync).not.toHaveBeenCalled()
  fireEvent.changeText(screen.getByLabelText('Số khách'),'4')
  sync.mockRejectedValueOnce(Error('network'))
  await save()
  expect(screen.queryAllByText(/Đã đồng bộ/)).toHaveLength(0)
  expect(store.getState().search.localDraft).toEqual(publicDraft)
  await save()
  expect(sync).toHaveBeenCalledTimes(2)
  expect(screen.getAllByText(/Đã đồng bộ/).length).toBeGreaterThan(0)
})

test('context outage after direct auth returns to an editable draft without a success banner',async()=>{
  store.dispatch(search.actions.edit(publicDraft))
  jest.mocked(session.login).mockResolvedValueOnce('unsynced')
  await authenticate('login')
  expect(replace).toHaveBeenLastCalledWith('/(tabs)/search')
  screen.unmount()
  render(<Shell/>)
  await act(async()=>{})
  expect(screen.getByText(/Nhu cầu chưa đồng bộ/)).toBeTruthy()
  expect(screen.queryAllByText(/Đã đồng bộ/)).toHaveLength(0)
  expect(screen.getByLabelText('Số khách').props.value).toBe('4')
  await act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  expect(screen.queryByText(/Nhu cầu chưa đồng bộ/)).toBeNull()
})

test('SL02 choose up to three and open comparison for a single period',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  await openResults()
  const tap=(name:string)=>fireEvent.press(screen.getByLabelText(name))
  expect(screen.getByTestId('room-card-'+mockRooms[0].id).props.style.borderWidth).toBe(1)
  tap('Phòng Gỗ')
  expect(screen.getByRole('button',{name:'So sánh · 1/3'}).props.accessibilityState.disabled).toBe(true)
  tap('Phòng Sáng')
  tap('Phòng Vườn')
  tap('Phòng Đơn')
  expect(screen.getByText(/Chọn tối đa 3 phòng/)).toBeTruthy()
  expect(store.getState().comparison.ids).toHaveLength(3)
  tap('So sánh · 3/3')
  expect(screen.getByText('So sánh cùng kỳ')).toBeTruthy()
  const matrix=screen.getByLabelText('Bảng so sánh phòng')
  fireEvent(matrix,'layout',{nativeEvent:{layout:{width:288,height:700}}})
  expect(screen.getByTestId('criterion-Chính sách hủy').props.style).toEqual(
    expect.objectContaining({width:288,transform:expect.any(Array)}))

  expect(screen.getAllByText(/Chưa rõ · Bàn làm việc/)).toHaveLength(3)
  await act(async()=>{tap('Chọn Phòng Sáng')})
  expect(screen.getByText('Đặt ngay')).toBeTruthy()
  tap('Quay lại')
  expect(screen.getByText('So sánh cùng kỳ')).toBeTruthy()
})
test('SL02 empty differs from error. Retry keeps mandatory and the same period',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  await openResults()
  fireEvent.press(screen.getByText('Bộ lọc'))
  fireEvent.press(screen.getByLabelText('Bắt buộc Bàn làm việc'))
  jest.mocked(session.request).mockRejectedValueOnce(Error('SERVICE_UNAVAILABLE'))
  await act(async()=>{fireEvent.press(screen.getByText('Áp dụng'))})
  expect(screen.getByText(/Chưa tải được dữ liệu/)).toBeTruthy()
  const before=store.getState().search.localDraft
  expect(before.filters?.mandatory).toEqual(['desk'])
  jest.mocked(session.request).mockResolvedValueOnce({...mockResult(),items:[]})
  await act(async()=>{fireEvent.press(screen.getByText('Thử lại'))})
  expect(screen.getByText(/Chưa có phòng đáp ứng/)).toBeTruthy()
  expect(store.getState().search.localDraft).toEqual(before)
})
test('SL02 cancel editing without clearing previous filters or period',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  const before=store.getState().search.localDraft
  fireEvent.press(screen.getByLabelText('Chọn ngày ở'))
  fireEvent.press(screen.getByText('Xóa ngày'))
  fireEvent.press(screen.getByText('Hủy'))
  fireEvent.press(screen.getByText('Bộ lọc'))
  fireEvent.press(screen.getByLabelText('Ưu tiên Chất liệu gỗ'))
  fireEvent.press(screen.getByText('Hủy'))
  expect(store.getState().search.localDraft).toEqual(before)
})

test('search CTA opens the missing fact before transport',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  expect(screen.queryByText('Nhập chi tiết')).toBeNull()
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  expect(screen.getByText('Chọn đủ ngày nhận và trả phòng.')).toBeTruthy()
  expect(screen.getByText('Xóa ngày')).toBeTruthy()
  // The home lists may load. No search or draft request may leave the app.
  expect(jest.mocked(session.request).mock.calls.filter(([path])=>!['home','flash-sales','notices'].includes(path))).toEqual([])
})
test.each(['NOT_FOUND','expired'])('recover %s and retain draft',async code=>{
  render(<Shell/>)
  await act(async()=>{})
  await openResults()
  fireEvent.press(screen.getByLabelText('Quay lại'))
  jest.mocked(session.request).mockRejectedValueOnce(Error(code))
  await act(async()=>{fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))})
  expect(store.getState().browse.page).toBe('start')
  expect(store.getState().search.localDraft.guests).toBe('1')
  if(code==='expired')expect(session.clear).toHaveBeenCalled()
  else expect(session.context).toBeUndefined()
})
test('hotel facilities show as pictures, the ones guests ask for first, and are not repeated as text',()=>{
  const {Facilities,withoutFacilities}=require('../src/features/search/components/Facilities')
  const names=['Wifi miễn phí','Giặt là','Đổi tiền','Tổ chức sự kiện','Phòng họp','Quầy bar','Nhà hàng','Thang máy','Spa làm đẹp','Bể bơi ngoài trời']
  render(<Facilities names={names}/>)
  expect(screen.getByLabelText('Spa làm đẹp')).toBeTruthy()
  expect(screen.queryByLabelText('Tổ chức sự kiện')).toBeTruthy()
  expect(screen.queryByLabelText('Quầy bar')).toBeNull()
  fireEvent.press(screen.getByText('Xem tất cả 10 tiện ích'))
  for(const name of names)expect(screen.getByLabelText(name)).toBeTruthy()
  expect(withoutFacilities('Khách sạn 4 sao\nSức khỏe & Spa: Spa làm đẹp\nDịch vụ phòng: Tivi, Két an toàn',names)).toBe('Khách sạn 4 sao\nDịch vụ phòng: Tivi, Két an toàn')
})
/** The results page is long, and the guest scrolls close to its end. */
const nearEnd=async(y:number)=>{
  const page=screen.UNSAFE_getAllByType(require('react-native').ScrollView)[0]
  fireEvent(page,'layout',{nativeEvent:{layout:{x:0,y:0,width:390,height:800}}})
  fireEvent(page,'contentSizeChange',390,9000)
  await act(async()=>{fireEvent.scroll(page,{nativeEvent:{contentOffset:{y}}})})
}
test('20 + duplicate + room 21, retry, comparison and expired page',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  const api=jest.mocked(session.request)
  api.mockImplementationOnce(async()=>{
    const first=mockResult()
    const seed=first.items[0]
    const rooms=Array.from({length:21},(_,i)=>({...seed,room:{...seed.room,
      id:seed.room.id.slice(0,-2)+String(i).padStart(2,'0'),name:'Test '+(i+1)}}))
    api.mockRejectedValueOnce(Error('network')).mockResolvedValueOnce({...first,items:rooms.slice(19),nextCursor:'b'})
      .mockRejectedValueOnce(Error('RESULT_SET_EXPIRED'))
    return {...first,items:rooms.slice(0,20),nextCursor:'a'}
  })
  await openResults(20)
  const tap=async(label:string)=>act(async()=>{fireEvent.press(screen.getByLabelText(label))})
  const pages=()=>api.mock.calls.filter(([,,body])=>(body as {cursor?:string}|undefined)?.cursor).length
  await tap('Test 1')
  expect(screen.queryByText('Xem thêm phòng')).toBeNull()
  await nearEnd(1000);expect(pages()).toBe(0)
  // Near the end the next rooms are asked for once. A failure waits for a tap.
  await nearEnd(7500);await nearEnd(7600);await nearEnd(7700)
  expect(pages()).toBe(1)
  await nearEnd(1000)
  await tap('Tải tiếp phòng')
  await tap('Test 21')
  expect(store.getState().browse.result?.items).toHaveLength(21)
  expect(store.getState().comparison.resultSetId).toEqual(store.getState().browse.result?.resultSetId)
  await tap('So sánh · 2/3')
  await tap('Quay lại')
  await nearEnd(8000)
  expect(store.getState().browse.dirty).toBe(true)
  expect(screen.getByText('Tìm lại')).toBeTruthy()
})

test('late next page after Back cannot append',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  const api=jest.mocked(session.request)
  api.mockImplementationOnce(async()=>({...mockResult(),nextCursor:'next'}))
  await openResults()
  const prior=store.getState().browse.result
  let resolve!:(v:unknown)=>void
  api.mockImplementationOnce(()=>new Promise(done=>{resolve=done}))
  await nearEnd(8000)
  expect(screen.getByText('Đang tải thêm phòng…')).toBeTruthy()
  fireEvent.press(screen.getByLabelText('Quay lại'))
  await act(async()=>{resolve({...mockResult(),expiresAt:prior?.expiresAt})})
  expect(store.getState().browse.result).toBe(prior)
  expect(store.getState().browse.page).toBe('start')
})

test('S04 comparison, S03 eligible room navigation and two aligned policies',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  const policy='Hủy trước ngày nhận phòng theo điều kiện của kỳ lưu trú. '.repeat(6)
  jest.mocked(session.request).mockImplementationOnce(async()=>{
    const result=mockResult()
    const first=result.items[0]
    first.room={...first.room,policy:{...first.room.policy,summary:policy}}
    return result
  })
  await openResults()
  const tap=async(name:string)=>act(async()=>{fireEvent.press(screen.getByLabelText(name))})
  await tap('Mở Phòng Gỗ')
  await tap('+ So sánh')
  expect(screen.getByLabelText('Đã chọn').props.accessibilityState.checked).toBe(true)
  await tap('Mẫu · Đà Lạt')
  expect(screen.getByText('Cơ sở mẫu')).toBeTruthy()
  expect(screen.queryByLabelText('Mở Phòng Đơn')).toBeNull()
  await tap('Mở Phòng Sáng')
  expect(store.getState().browse.roomId).toBe(mockRooms[1].id)
  await tap('+ So sánh')
  expect(screen.getByLabelText('Đã chọn').props.accessibilityState.checked).toBe(true)
  await tap('Quay lại')
  expect(screen.getByText('Đã chọn 2 phòng · Tối đa 3')).toBeTruthy()
  await tap('So sánh · 2/3')
  expect(screen.getByText('Chính sách hủy')).toBeTruthy()
  expect(screen.getByLabelText('Phòng Gỗ, Chính sách hủy, '+policy).props.numberOfLines).toBeUndefined()
  expect(screen.getByLabelText('Phòng Sáng, Chính sách hủy, Chính sách mẫu')).toBeTruthy()
  await tap('Bỏ Phòng Gỗ')
  expect(screen.getByText('Chọn thêm một phòng để so sánh')).toBeTruthy()
})

test.each([['',''],['2090-06-25',''],['','2090-06-27']])('T04 keep partial draft %s %s but block search',async(start,end)=>{
  render(<Shell/>)
  await act(async()=>{})
  await edit({checkIn:start,checkOut:end})
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  expect(screen.getByText('Chọn đủ ngày nhận và trả phòng.')).toBeTruthy()
  expect(store.getState().search.localDraft).toMatchObject({checkIn:start,checkOut:end})
  // The home lists may load. No search or draft request may leave the app.
  expect(session.sync).not.toHaveBeenCalled()
  expect(jest.mocked(session.request).mock.calls.filter(([path])=>!['home','flash-sales','notices'].includes(path))).toEqual([])
})

test('photos come from the API and only for their own room',()=>{
  const {catalogImage,Photo}=require('../src/shared/ui/RoomPhoto')
  const image=(roomId:string)=>({id:'c5380bea-ef54-50f3-9180-3ceee1303349',roomId,version:3,alt:'Giường'})
  expect(catalogImage({id:'a',images:[image('b')]})).toBeUndefined()
  render(<Photo room={{id:'a',images:[image('b'),image('a')]}}/>)
  expect(screen.getByLabelText('Giường').props.source.uri).toMatch(/^http:\/\/[\w.]+:3000\/api\/v1\/images\/c5380bea-ef54-50f3-9180-3ceee1303349\?v=3$/)
})

test('S02 → Back → assistant → search retains result and comparison',async()=>{
  const home=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  await openResults()
  fireEvent.press(screen.getByLabelText('Phòng Gỗ'))
  expect(screen.queryByRole('tab')).toBeNull()
  fireEvent.press(screen.getByLabelText('Quay lại'))
  expect(screen.getByRole('tab',{name:'Tìm phòng'}).props.accessibilityState.selected).toBe(true)
  fireEvent.press(screen.getByRole('tab',{name:'Trợ lý'}))
  expect(replace).toHaveBeenCalledWith('/(tabs)/assistant')
  home.unmount()
  const chat=render(<Shell page="chat"/>)
  await act(async()=>{await Promise.resolve()})
  fireEvent.press(screen.getByRole('tab',{name:'Tìm phòng'}))
  expect(replace).toHaveBeenCalledWith('/(tabs)/search')
  chat.unmount()
  render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  await act(async()=>fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'})))
  expect(screen.getByLabelText('Phòng Gỗ').props.accessibilityState.checked).toBe(true)
  expect(screen.getByLabelText('Lưu Phòng Gỗ')).toBeTruthy()
})

test('S03 fourth selection warns inside the hotel card without replacing a selection',async()=>{
  render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  await openResults()
  const tap=async(name:string)=>act(async()=>{fireEvent.press(screen.getByLabelText(name))})
  for(const room of mockRooms.slice(1))await tap(room.name)
  const before=store.getState().comparison.ids
  expect(before).toHaveLength(3)
  await tap('Mở Phòng Gỗ')
  await tap('Mẫu · Đà Lạt')
  await tap('Phòng Gỗ')
  const card=within(screen.getByTestId('room-card-'+mockRooms[0].id))
  expect(card.getByText(/Chọn tối đa 3 phòng/)).toBeTruthy()
  expect(store.getState().comparison.ids).toEqual(before)
  await tap('Phòng Sáng')
  expect(card.queryByRole('alert')).toBeNull()
})

test('S08 registered identity, device settings and logout cancel then confirm',async()=>{
  const old=session.user
  session.user={kind:'REGISTERED',id:'demo',email:'owner@example.test'}
  try{
    render(<Shell page="account"/>)
    await act(async()=>{await Promise.resolve()})
    expect(screen.queryByText('O')).toBeNull()
    expect(screen.getByText('O',{includeHiddenElements:true})).toBeTruthy()
    expect(screen.getByText('owner@example.test')).toBeTruthy()
    expect(screen.getByText('Đã đăng nhập')).toBeTruthy()
    const settings=jest.spyOn(require('react-native').Linking,'openSettings').mockResolvedValue(undefined)
    fireEvent.press(screen.getByText('Cài đặt thông báo'))
    expect(settings).toHaveBeenCalledTimes(1)
    settings.mockRestore()
    fireEvent.press(screen.getByText('Đăng xuất'))
    expect(screen.getByText('Đăng xuất khỏi thiết bị này?')).toBeTruthy()
    fireEvent.press(screen.getByText('Ở lại'))
    expect(screen.queryByText('Đăng xuất khỏi thiết bị này?')).toBeNull()
    expect(session.user?.id).toBe('demo')
    expect(session.logout).not.toHaveBeenCalled()
    fireEvent.press(screen.getByText('Đăng xuất'))
    const dialog=within(screen.getByTestId('confirm-dialog'))
    await act(async()=>{fireEvent.press(dialog.getByText('Đăng xuất'))})
    expect(session.logout).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith('/(tabs)/search')
  }finally{session.user=old}
})

test.each(['home','chat','trips','account'] as const)('one AppHeader on %s',async page=>{
  render(<Shell page={page}/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.getAllByLabelText('TraVi')).toHaveLength(1)
  expect(screen.getAllByLabelText('Thông báo')).toHaveLength(1)
  expect(screen.queryByRole('button',{name:'Tài khoản'})).toBeNull()
  expect(screen.getAllByRole('tab').map(x=>x.props.accessibilityLabel)).toEqual(['Tìm phòng','Trợ lý','Chuyến đi','Tài khoản'])
  if(page==='account')return
  fireEvent.press(screen.getByText('Tài khoản'))
  expect(replace).toHaveBeenCalledWith('/account')
})

test('S08 guest cannot see identity or private actions',async()=>{
  const old=session.user
  session.user={id:'guest',kind:'GUEST',email:'hidden@example.test'}
  try{
    render(<Shell page="account"/>)
    await act(async()=>{await Promise.resolve()})
    expect(screen.queryByText('hidden@example.test')).toBeNull()
    expect(screen.queryByText('Đăng xuất')).toBeNull()
    expect(screen.queryByText('Đã lưu')).toBeNull()
    expect(screen.queryByText('Đã đặt')).toBeNull()
    fireEvent.press(screen.getByText('Đăng nhập'))
    expect(replace).toHaveBeenCalledWith('/auth/login')
  }finally{session.user=old}
})

test.each(['S04','S05'])('%s guest returns to requested room without auto-booking',async origin=>{
  session.user=undefined
  const view=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  await openResults()
  fireEvent.press(screen.getByLabelText('Phòng Gỗ'))
  fireEvent.press(screen.getByLabelText('Phòng Sáng'))
  if(origin==='S04')await act(async()=>{fireEvent.press(screen.getByLabelText('Mở Phòng Gỗ'))})
  else fireEvent.press(screen.getByText('So sánh · 2/3'))
  await act(async()=>{fireEvent.press(screen.getByText(origin==='S04'?'Đặt ngay':'Đặt ngay · Phòng Gỗ'))})
  fireEvent.press(await screen.findByText('Đăng nhập'))
  expect(store.getState().comparison.pending?.selectedRoomIds).toEqual([mockRooms[0].id])
  view.unmount()
  const issue=jest.spyOn(require('../src/data/issue-quote'),'issueQuote').mockResolvedValue(undefined)
  try{
    session.user={id:'owner',kind:'REGISTERED',email:null}
    render(<Shell/>)
    await waitFor(()=>expect(issue).toHaveBeenCalledWith(mockRooms[0].id,expect.any(Function)))
    expect(store.getState().comparison.ids).toHaveLength(2)
    expect(store.getState().comparison.pending).toBeNull()
  }finally{issue.mockRestore();session.user=undefined}
})

test('Đặt ngay spins while the server checks, takes one press and comes back after a failure',async()=>{
  const old=session.user;session.user={id:'owner',kind:'REGISTERED',email:null}
  let finish=(_:Error)=>{}
  const issue=jest.spyOn(require('../src/data/issue-quote'),'issueQuote').mockImplementation(()=>new Promise((_,no)=>{finish=no}))
  try{
    render(<Shell/>)
    await act(async()=>{await Promise.resolve()})
    await openResults()
    await act(async()=>{fireEvent.press(screen.getByLabelText('Mở Phòng Gỗ'))})
    await act(async()=>{fireEvent.press(screen.getByLabelText('Đặt ngay'))})
    const button=screen.getByLabelText('Đặt ngay')
    expect(button.props.accessibilityState).toMatchObject({busy:true,disabled:true});expect(screen.getByText('Đang kiểm tra…')).toBeTruthy()
    await act(async()=>{fireEvent.press(button)})
    expect(issue).toHaveBeenCalledTimes(1)
    await act(async()=>{finish(Error('AVAILABILITY_CHANGED'))})
    expect(screen.queryByText('Đang kiểm tra…')).toBeNull()
  }finally{issue.mockRestore();session.user=old}
})

test.each(['ready','empty','retry'])('S12 sold out returns to fresh S02 %s with unchanged draft',async mode=>{
  const id='a'.repeat(36)
  const entry=render(<Shell/>)
  await act(async()=>{})
  await openResults()
  const draft=store.getState().search.localDraft
  entry.unmount()
  store.dispatch(browse.actions.change({page:'room',roomId:mockRooms[0].id}))
  const fixture=session as any
  fixture.user={id:'owner',kind:'REGISTERED',email:null}
  fixture.verifiedBookingUid='fixture'
  fixture.port.load=async()=>null
  const write=fixture.savePrivate
  fixture.savePrivate=jest.fn(async()=>{})
  const original=(session.request as jest.Mock).getMockImplementation()
  let results:ReturnType<typeof render>|undefined
  let searches=0,posts=0
  ;(session.request as jest.Mock).mockImplementation(async(path,method,body,_key,clock)=>{
    if(path==='quotes/'+id){
      clock(new Date().toISOString())
      return {id,roomId:mockRooms[0].id,contextRevision:1,criteria:session.context!.criteria,
        price:{totalVnd:2,nights:[]},policy:{version:1,summary:'Mẫu'},expiresAt:new Date(Date.now()+300000).toISOString()}
    }
    if(path==='me')return fixture.user
    if(path==='bookings'){posts++;throw Error('AVAILABILITY_CHANGED')}
    if(path==='contexts/context/search'){
      searches++
      if(mode==='retry'&&searches===1)throw Error('network')
      const fresh=mockResult()
      return {...fresh,items:mode==='empty'?[]:fresh.items.slice(1)}
    }
    throw Error('unexpected '+path)
  })
  try{
    const review=render(<Shell page="stays" flow="quote" resource={id}/>)
    fireEvent.press(await screen.findByRole('checkbox'))
    fireEvent.press(screen.getByText('Xác nhận đặt phòng'))
    fireEvent.press(await screen.findByText('Tìm phòng khác'))
    expect(store.getState().browse.page).toBe('results')
    expect(store.getState().browse.result).toBeUndefined()
    review.unmount()
    results=render(<Shell/>)
    if(mode==='retry'){
      await screen.findByText(/Chưa tải được dữ liệu/)
      expect(screen.queryByText('Phòng Gỗ')).toBeNull()
      fireEvent.press(screen.getByText('Thử lại'))
    }
    await screen.findByText(mode==='empty'?/Chưa có phòng đáp ứng/:/3 phòng/)
    expect(screen.queryByText('Phòng Gỗ')).toBeNull()
    expect(store.getState().search.localDraft).toEqual(draft)
    expect(searches).toBe(mode==='retry'?2:1)
    expect(posts).toBe(1)
  }finally{
    results?.unmount()
    store.dispatch(bookings.util.resetApiState())
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,50))})
    ;(session.request as jest.Mock).mockImplementation(original!)
    delete fixture.verifiedBookingUid
    fixture.savePrivate=write
    delete fixture.port.load
    session.user=undefined
  }
})

test.each(['Đã lưu','Đã đặt'])('S08 opens S09 via %s',async name=>{
  const old=session.user
  session.user={id:'owner',kind:'REGISTERED',email:'demo@example.test'}
  try{
    render(<Shell page="account"/>)
    await act(async()=>{})
    fireEvent.press(screen.getByText(name))
    expect(replace).toHaveBeenLastCalledWith('/(tabs)/stays')
  }finally{session.user=old}
})

test('G1-F01 the typed form leaves after ACK and preserves the draft',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  await edit({guests:'21'})
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  fireEvent.changeText(screen.getByLabelText('Số khách'),'3')
  await act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  expect(screen.queryByLabelText('Số khách')).toBeNull()
  expect(screen.getByText('Đã đồng bộ bản nháp.')).toBeTruthy()
  expect(store.getState().search.localDraft.guests).toBe('3')
})

test('account tab returns to S01 after a transaction left an old detail underneath',async()=>{
  store.dispatch(browse.actions.change({page:'room',dirty:true}))
  render(<Shell page="account"/>)
  await act(async()=>{await Promise.resolve()})
  fireEvent.press(screen.getByRole('tab',{name:'Tìm phòng'}))
  expect(store.getState().browse.page).toBe('start')
})

describe('tab switch after a verified start',()=>{
  const native=jest.requireMock('../src/core/session/native') as {hydrate:jest.Mock}
  async function visit(){
    const first=render(<Shell/>)
    await act(async()=>{await Promise.resolve()})
    expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
    first.unmount()
    native.hydrate.mockClear()
  }
  function hold(){
    const settle={resolve:()=>{},reject:(_:Error)=>{}}
    native.hydrate.mockImplementationOnce(()=>new Promise<void>((resolve,reject)=>{Object.assign(settle,{resolve,reject})}))
    return settle
  }
  test.each(['account','trips','chat'] as const)('%s shows content at once while it revalidates',async page=>{
    await visit()
    const check=hold()
    render(<Shell page={page}/>)
    expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
    expect(screen.queryAllByText('Thử lại')).toHaveLength(0)
    for(const tab of screen.getAllByRole('tab'))expect(tab.props.accessibilityState.disabled).toBe(false)
    expect(native.hydrate).toHaveBeenCalledTimes(1)
    await act(async()=>{check.resolve()})
  })
  test('expired session found during a second switch opens the gate on the visible tab',async()=>{
    await visit()
    const check=hold()
    const left=render(<Shell page="account"/>)
    left.unmount()
    render(<Shell page="trips"/>)
    expect(native.hydrate).toHaveBeenCalledTimes(1)
    await act(async()=>{check.reject(Error('expired'))})
    expect(await screen.findByText('Đăng nhập để tiếp tục')).toBeTruthy()
  })
  test('lost connection found in the background is reported with retry',async()=>{
    await visit()
    const check=hold()
    render(<Shell page="trips"/>)
    await act(async()=>{check.reject(Error('network'))})
    expect(await screen.findByText('Thử lại')).toBeTruthy()
  })
  test('another identity starts cold',async()=>{
    await visit()
    const check=hold()
    session.generation++
    render(<Shell page="trips"/>)
    expect(screen.getByText('Đang xử lý…')).toBeTruthy()
    await act(async()=>{check.resolve()})
    expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
    session.generation--
  })
})

test('floating bar stays mounted across routes and hides on a detail or with the keyboard',async()=>{
  const {Keyboard}=require('react-native')
  const events:Record<string,(()=>void)[]>={}
  const emit=(name:string)=>act(async()=>{for(const fn of events[name])fn()})
  const listen=jest.spyOn(Keyboard,'addListener').mockImplementation(((name:string,fn:()=>void)=>{(events[name]??=[]).push(fn);return {remove(){events[name]=events[name].filter(x=>x!==fn)}}}) as any)
  const layout=(page:'home'|'account'|'stays')=><><Screen key={page} page={page}/><TabBar/></>
  const view=render(layout('home'))
  await act(async()=>{await Promise.resolve()})
  const pill=screen.getByTestId('tab-pill')
  await act(async()=>{view.rerender(layout('account'))})
  expect(screen.getByRole('tab',{name:'Tài khoản'}).props.accessibilityState.selected).toBe(true)
  expect(screen.getByTestId('tab-pill')===pill).toBe(true)
  fireEvent.press(screen.getByRole('tab',{name:'Trợ lý'}))
  expect(replace).toHaveBeenLastCalledWith('/(tabs)/assistant')
  await emit('keyboardDidShow')
  expect(screen.queryByRole('tab')).toBeNull()
  await emit('keyboardDidHide')
  expect(screen.getAllByRole('tab')).toHaveLength(4)
  await act(async()=>{view.rerender(layout('stays'))})
  expect(screen.queryByRole('tab')).toBeNull()
  listen.mockRestore()
})

test('a restored search shows its own destination, and names match without accents',()=>{
  const {rememberPlaces,placeName,fold}=require('../src/core/places')
  const {meta}=require('../src/features/assistant/criteria-text')
  const {draft}=require('../src/domain/criteria')
  rememberPlaces([{id:draft.locationId,label:'Đà Lạt'}])
  expect(placeName()).toBe('Đà Lạt')
  expect(placeName('other')).toBeUndefined()
  rememberPlaces([{id:'danang',label:'Đà Nẵng'}])
  expect(meta({...draft,locationId:'danang'})).toContain('Đà Nẵng')
  expect(fold('Đà Nẵng')).toContain(fold(' da nang'))
})

describe('home lists',()=>{
  const item=(i:number,extra={})=>({room:mockRooms[i],hotelName:'Khách sạn '+i,location:{id:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a11',label:'Đà Nẵng'},
    nightlyFromVnd:900000,reasons:['LOCATION'],matched:[],weeklyBookings:0,weeklySaves:0,cover:null,...extra})
  function feed(value:unknown){
    jest.mocked(session.request).mockImplementation((async(path:string)=>{
      if(path!=='home')return mockResult()
      if(value instanceof Error)throw value
      return value
    }) as typeof session.request)
  }
  beforeEach(()=>session.privateCache.clear())
  afterEach(()=>{session.privateCache.clear();jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)})
  const data={personalized:true,recommended:[item(0)],hot:[item(1,{weeklyBookings:3}),item(2,{weeklySaves:2})],nextCursor:null}

  test('coming back reuses the feeds, saving a stay refreshes suggestions and a new account starts empty',async()=>{
    feed(data)
    const calls=(path:string)=>jest.mocked(session.request).mock.calls.filter(x=>x[0]===path).length
    jest.mocked(session.request).mockClear()
    const first=render(<Shell/>);expect(await screen.findByText('Gợi ý cho bạn')).toBeTruthy()
    const seen={home:calls('home'),sale:calls('flash-sales')};expect(seen.home).toBe(1)
    first.unmount();render(<Shell/>)
    expect(await screen.findByText('Gợi ý cho bạn')).toBeTruthy()
    await act(async()=>{});expect(calls('home')).toBe(1);expect(calls('flash-sales')).toBeLessThanOrEqual(seen.sale+1)
    await act(async()=>{store.dispatch(bookings.util.invalidateTags([{type:'Stay',id:'LIST'} as never]))})
    await waitFor(()=>expect(calls('home')).toBe(2))
    screen.unmount();store.dispatch(bookings.util.resetApiState())
    feed(new Promise(()=>{}));render(<Shell/>)
    expect(screen.queryByText('Gợi ý cho bạn')).toBeNull()
  })
  test('shows reasons, real counts and never shows sample entries',async()=>{
    feed(data)
    render(<Shell/>)
    expect(await screen.findByText('Gợi ý cho bạn')).toBeTruthy()
    expect(screen.getByText('Vì bạn quan tâm Đà Nẵng')).toBeTruthy()
    expect(screen.getByText('Khách sạn hot tuần này')).toBeTruthy()
    expect(screen.getByText('3 lượt đặt tuần này')).toBeTruthy()
    expect(screen.getByText('2 người lưu tuần này')).toBeTruthy()
    expect(screen.queryByText('Mục mẫu')).toBeNull()
  })
  test('the hot list starts with three hotels and opens in full',async()=>{
    feed({...data,hot:[1,2,3,0].map((n,i)=>({...item(n,{weeklyBookings:9-i}),hotelName:'Nơi '+i}))})
    render(<Shell/>)
    expect(await screen.findByLabelText(/^Hạng 3, Nơi 2,/)).toBeTruthy()
    expect(screen.queryByLabelText(/^Hạng 4,/)).toBeNull()
    fireEvent.press(screen.getByText('Xem tất cả'))
    expect(screen.getByLabelText(/^Hạng 4, Nơi 3,/)).toBeTruthy()
  })
  test('a card asks for dates, then searches its destination and opens the room',async()=>{
    feed(data)
    render(<Shell/>)
    const card=await screen.findByLabelText(/^Khách sạn 0,/)
    fireEvent.press(card)
    expect(screen.getByText('Nhận → Trả · Giờ Việt Nam')).toBeTruthy()
    expect(store.getState().search.localDraft).toMatchObject({label:'Đà Nẵng',locationId:item(0).location.id})
    fireEvent.press(screen.getByLabelText('Hủy'))
    await act(async()=>{store.dispatch(search.actions.edit({...store.getState().search.localDraft,checkIn:'2090-06-25',checkOut:'2090-06-27',guests:'1'}))})
    await act(async()=>{fireEvent.press(screen.getByLabelText(/^Khách sạn 0,/))})
    expect(session.sync).toHaveBeenCalledWith(expect.objectContaining({locationId:item(0).location.id,checkIn:'2090-06-25'}),null)
    expect(store.getState().browse).toMatchObject({page:'room',roomId:mockRooms[0].id})
  })
  describe('endless list',()=>{
    const {ScrollView}=require('react-native')
    const page=()=>screen.UNSAFE_getAllByType(ScrollView)[0]
    const more=()=>jest.mocked(session.request).mock.calls.filter(([path])=>path.startsWith('home/suggestions')).map(([path])=>path)
    const hotel=(i:number)=>item(i%mockRooms.length,{hotelName:'Nơi '+i,room:{...mockRooms[i%mockRooms.length],id:'00000000-0000-4000-8000-00000000000'+i}})
    async function open(answer:(cursor:string)=>Promise<unknown>){
      jest.mocked(session.request).mockImplementation((async(path:string)=>path==='home'?{...data,hot:[],recommended:[hotel(0)],nextCursor:'c1'}:
        path.startsWith('home/suggestions')?answer(path.split('cursor=')[1]):mockResult()) as typeof session.request)
      jest.mocked(session.request).mockClear()
      render(<Shell/>)
      fireEvent(page(),'layout',{nativeEvent:{layout:{x:0,y:0,width:390,height:800}}})
      fireEvent(page(),'contentSizeChange',390,6000)
      expect(await screen.findByLabelText(/^Nơi 0,/)).toBeTruthy()
      await act(async()=>{await new Promise(done=>setTimeout(done,50))})
    }
    const scroll=(y:number)=>act(async()=>{fireEvent.scroll(page(),{nativeEvent:{contentOffset:{y}}})})

    test('asks for the next page once near the end, shows loading, then says it is over',async()=>{
      let send=(_:unknown)=>{}
      await open(cursor=>cursor==='c1'?new Promise(done=>{send=done}):Promise.resolve({items:[hotel(2)],nextCursor:null}))
      expect(more()).toEqual([])
      await scroll(1000);expect(more()).toEqual([])
      await scroll(4300);await scroll(4600);await scroll(5200)
      expect(more()).toEqual(['home/suggestions?cursor=c1'])
      expect(screen.getByText('Đang tải thêm khách sạn…')).toBeTruthy()
      await act(async()=>{send({items:[hotel(1)],nextCursor:'c2'})})
      expect(await screen.findByLabelText(/^Nơi 1,/)).toBeTruthy()
      // Still at the end: the page after it comes without another scroll.
      expect(await screen.findByLabelText(/^Nơi 2,/)).toBeTruthy()
      expect(more()).toEqual(['home/suggestions?cursor=c1','home/suggestions?cursor=c2'])
      expect(await screen.findByText('Bạn đã xem hết khách sạn.')).toBeTruthy()
      await scroll(5100);expect(more()).toHaveLength(2)
    })
    test('a failed page keeps the hotels and waits for a tap',async()=>{
      let broken=true
      await open(async()=>{if(broken)throw Error('network');return {items:[hotel(1)],nextCursor:null}})
      await scroll(5200)
      const again=await screen.findByText('Tải tiếp khách sạn')
      expect(screen.getByLabelText(/^Nơi 0,/)).toBeTruthy()
      await scroll(5100);await scroll(5200);expect(more()).toHaveLength(1)
      broken=false
      await act(async()=>{fireEvent.press(again)})
      expect(await screen.findByLabelText(/^Nơi 1,/)).toBeTruthy()
    })
    test('an old cursor starts a new list by itself',async()=>{
      await open(async()=>{await new Promise(done=>setTimeout(done,20));throw Error('RESULT_SET_EXPIRED')})
      const homes=()=>jest.mocked(session.request).mock.calls.filter(([path])=>path==='home').length
      expect(homes()).toBe(1)
      await scroll(5200)
      await waitFor(()=>expect(homes()).toBeGreaterThan(1))
      expect(screen.queryByText('Tải tiếp khách sạn')).toBeNull()
      expect(screen.getByLabelText(/^Nơi 0,/)).toBeTruthy()
      screen.unmount()
    })
  })
  test('a failed load keeps search usable and can retry',async()=>{
    feed(Error('network'))
    render(<Shell/>)
    const again=await screen.findByText('Tải lại gợi ý')
    expect(screen.getByRole('button',{name:'Tìm phòng'})).toBeTruthy()
    feed({...data,personalized:false})
    await act(async()=>{fireEvent.press(again)})
    expect(screen.getByText('Khám phá điểm đến')).toBeTruthy()
  })
})

test('returning to the search tab keeps the scroll position',async()=>{
  const {ScrollView}=require('react-native')
  const page=()=>screen.UNSAFE_getAllByType(ScrollView)[0]
  const layout=(name:'home'|'account')=><><Screen key={name} page={name}/><TabBar/></>
  const view=render(layout('home'))
  await act(async()=>{await Promise.resolve()})
  fireEvent.scroll(page(),{nativeEvent:{contentOffset:{y:420}}})
  fireEvent.press(screen.getByRole('tab',{name:'Tài khoản'}))
  view.rerender(layout('account'))
  await act(async()=>{await Promise.resolve()})
  view.rerender(layout('home'))
  const moves=jest.spyOn(page().instance,'scrollTo')
  // The mock is shared with the first page, which opened at the top.
  moves.mockClear()
  fireEvent(page(),'contentSizeChange',390,2000)
  await act(async()=>{await new Promise(done=>setTimeout(done,50))})
  expect(moves.mock.calls.length).toBeGreaterThan(1)
  expect(moves.mock.calls.every(([to])=>(to as {y:number}).y===420)).toBe(true)
})

test('the device gets coming notices once, drops old ones and shows a warning a single time',async()=>{
  const api=require('expo-notifications'),{deliver}=require('../src/features/notices/device')
  const old={...api},saved:Record<string,string>={},port=session.port as any,was={load:port.load,save:port.save}
  const scheduled:any[]=[{identifier:'weather:old'},{identifier:'weather:due',trigger:{value:Date.now()-1000}},{identifier:'other'}]
  Object.assign(api,{getPermissionsAsync:async()=>({granted:true}),setNotificationHandler:jest.fn(),setNotificationChannelAsync:jest.fn(async()=>{}),AndroidImportance:{HIGH:4},AndroidNotificationPriority:{HIGH:'high'},SchedulableTriggerInputTypes:{DATE:'date'},
    getAllScheduledNotificationsAsync:async()=>scheduled,cancelScheduledNotificationAsync:jest.fn(async()=>{}),scheduleNotificationAsync:jest.fn(async()=>'')})
  port.load=async(k:string)=>saved[k]??null;port.save=async(k:string,v:string)=>{saved[k]=v}
  const at=new Date(Date.now()+3600000).toISOString()
  const feed={unread:2,upcoming:[{id:'weather:next',title:'Thời tiết Đà Lạt hôm nay',body:'có mây',at}],items:[
    {id:'weather:bad',kind:'SEVERE_WEATHER',title:'Nguy hiểm',body:'gió',at,unread:true,bookingId:'b'},{id:'booking:1',kind:'BOOKING',title:'x',body:'y',at,unread:true,bookingId:'b'}]}
  try{
    await deliver(feed,()=>true);await deliver(feed,()=>true)
    expect(api.cancelScheduledNotificationAsync.mock.calls).toEqual([['weather:old'],['weather:old']])
    const sent=api.scheduleNotificationAsync.mock.calls.map(([x]:any)=>x)
    expect(sent.map((x:any)=>x.identifier)).toEqual(['weather:next','weather:bad','weather:next'])
    // A silent notice never pops up over the screen.
    expect(await api.setNotificationHandler.mock.calls[0][0].handleNotification()).toMatchObject({shouldPlaySound:true,priority:'high'});expect(sent.every((x:any)=>x.content.priority==='high')).toBe(true)
    expect(sent[0].trigger).toMatchObject({type:'date',date:new Date(at)});expect(sent[1].content.data).toEqual({bookingId:'b'})
    api.scheduleNotificationAsync.mockClear()
    await deliver(feed,()=>false)
    api.getPermissionsAsync=async()=>({granted:false,status:'denied'});await deliver(feed,()=>true)
    expect(api.scheduleNotificationAsync).not.toHaveBeenCalled()
  }finally{for(const k of Object.keys(api))delete api[k];Object.assign(api,old);Object.assign(port,was)}
})
test('notice times read as hours, yesterday, days, then a date',()=>{
  const {ago}=require('../src/domain/notice'),now=Date.parse('2026-12-27T03:00:00Z')
  expect(['2026-12-27T02:59:40Z','2026-12-27T02:15:00Z','2026-12-27T01:50:00Z','2026-12-26T05:00:00Z','2026-12-26T02:00:00Z','2026-12-24T02:00:00Z','2026-12-20T01:00:00Z','2026-12-18T20:00:00Z'].map(x=>ago(x,now)))
    .toEqual(['Vừa xong','45 phút trước','1 giờ trước','22 giờ trước','Hôm qua','3 ngày trước','7 ngày trước','19/12/26'])
})
test('the bell counts unread notices, marks them seen and opens the booking',async()=>{
  const row={id:'booking:1',kind:'BOOKING',title:'Đặt phòng đã được xác nhận',body:'Mẫu · 25/06–27/06',at:new Date(Date.now()-120000).toISOString(),unread:true,bookingId:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a13'}
  const sale={...row,id:'sale:1',kind:'FLASH_SALE',title:'Flash Sale đang diễn ra',unread:false,bookingId:null}
  jest.mocked(session.request).mockImplementation((async(path:string)=>path==='notices'?{items:[row,sale],upcoming:[],unread:1}:path==='notices/seen'?{items:[{...row,unread:false},sale],upcoming:[],unread:0}:mockResult()) as typeof session.request)
  try{
    session.privateCache.clear()
    render(<Shell/>)
    fireEvent.press(await screen.findByLabelText('Thông báo, 1 chưa đọc'))
    expect(await screen.findByLabelText(/^Chưa đọc, Đặt phòng đã được xác nhận.*2 phút trước$/)).toBeTruthy()
    await waitFor(()=>expect(session.request).toHaveBeenCalledWith('notices/seen','POST',{until:row.at}))
    fireEvent.press(screen.getByLabelText(/^Chưa đọc, Đặt phòng/))
    await waitFor(()=>expect(replace).toHaveBeenCalledWith({pathname:'/bookings/[id]',params:{id:row.bookingId}}))
    expect(screen.getByLabelText('Thông báo')).toBeTruthy()
  }finally{session.privateCache.clear();jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)}
})
test('Back from an opened notice returns to the tab where it was read',async()=>{
  const {memory}=require('../src/shell/route-memory'),{cameBack}=require('../src/shared/ui/turn'),at=new Date(Date.now()-120000).toISOString()
  const row={kind:'BOOKING',title:'Đặt phòng đã được xác nhận',body:'Mẫu',at,unread:false,id:'booking:1',bookingId:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a13'}
  const place='2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a11'
  const items=[row,{...row,id:'sale:1',kind:'FLASH_SALE',title:'Flash Sale đang diễn ra',bookingId:null},
    {...row,id:'weather:1',kind:'DAILY_WEATHER',title:'Thời tiết Đà Lạt',bookingId:null,weather:{locationId:place,date:'2026-12-31'}}]
  jest.mocked(session.request).mockImplementation((async(path:string)=>path==='notices'?{items,upcoming:[],unread:0}:mockResult()) as typeof session.request)
  const press=async(title:RegExp)=>{fireEvent.press(await screen.findByLabelText('Thông báo'));fireEvent.press(await screen.findByLabelText(title))}
  try{
    session.privateCache.clear();replace.mockClear()
    const trips=render(<Shell page="trips"/>)
    await press(/^Đặt phòng đã/)
    await waitFor(()=>expect(replace).toHaveBeenCalledWith({pathname:'/bookings/[id]',params:{id:row.bookingId}}))
    expect(memory.position.notice).toMatchObject({page:'trips',target:row.bookingId})
    trips.unmount();replace.mockClear()
    const booking=render(<Shell page="stays" flow="booking" resource={row.bookingId}/>)
    await act(async()=>{});fireEvent.press((await screen.findAllByLabelText('Quay lại'))[0])
    expect(replace).toHaveBeenCalledWith('/(tabs)/trips');expect(cameBack()).toBe(true)
    booking.unmount();replace.mockClear()
    const chat=render(<Shell page="trips"/>)
    await press(/^Flash Sale đang/)
    await waitFor(()=>expect(replace).toHaveBeenCalledWith('/(tabs)/search'))
    expect(store.getState().browse.page).toBe('sale')
    chat.unmount();replace.mockClear()
    const home=render(<Shell/>)
    fireEvent.press(await screen.findByLabelText('Quay lại'))
    expect(replace).toHaveBeenCalledWith('/(tabs)/trips')
    home.unmount();replace.mockClear()
    render(<Shell page="trips"/>)
    expect(store.getState().browse.page).toBe('start')
    await press(/^Thời tiết Đà Lạt/)
    await waitFor(()=>expect(replace).toHaveBeenCalledWith({pathname:'/weather',params:{locationId:place,checkIn:'2026-12-31',checkOut:'2027-01-01'}}))
  }finally{screen.unmount();memory.position={generation:-1};store.dispatch(browse.actions.clear());session.privateCache.clear();jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)}
})
test('typing a place searches around it, and picking a city clears the point',async()=>{
  const city={locationId:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a11',locationLabel:'Đà Nẵng'},at={latitude:16.06,longitude:108.24}
  const items=[{kind:'CITY',id:city.locationId,name:'Đà Nẵng',address:null,...city,...at},
    {kind:'ATTRACTION',id:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a12',name:'Cầu Rồng',address:'Sơn Trà',...city,...at}]
  const before=session.port.send,send=jest.spyOn(session.port,'send')
  send.mockImplementation((async(path:string,...rest:unknown[])=>path.startsWith('places?')?{ok:true,status:200,json:async()=>({data:{items}})}:(before as (...x:unknown[])=>unknown)(path,...rest)) as typeof session.port.send)
  try{
    render(<Shell/>)
    await act(async()=>{})
    fireEvent.press(screen.getByLabelText('Sửa điểm đến'))
    fireEvent.changeText(screen.getByLabelText('Tìm địa điểm'),'da nang')
    const spot=await screen.findByLabelText(/^Cầu Rồng, Điểm tham quan/)
    await act(async()=>{fireEvent.press(spot)})
    expect(store.getState().search.localDraft).toMatchObject({locationId:city.locationId,near:{...at,label:'Cầu Rồng'}})
    expect(screen.getByText('Cầu Rồng')).toBeTruthy()
    fireEvent.press(screen.getByLabelText('Sửa điểm đến'))
    fireEvent.changeText(screen.getByLabelText('Tìm địa điểm'),'da nang')
    const town=await screen.findByLabelText('Đà Nẵng, Thành phố')
    await act(async()=>{fireEvent.press(town)})
    expect(store.getState().search.localDraft.near).toBeUndefined()
  }finally{send.mockRestore()}
})

test('typing a hotel name opens that hotel, even from the second page of results',async()=>{
  const hotelId=mockRooms[0].hotelId,city={locationId:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a11',locationLabel:'Đà Nẵng'}
  const items=[{kind:'HOTEL',id:hotelId,name:'InterContinental',address:'Sơn Trà',...city,latitude:16.1,longitude:108.3,
    sale:{roomId:mockRooms[0].id,roomName:'Deluxe',percentOff:50,from:'2090-07-01',to:'2090-07-20',endsAt:new Date(Date.now()+3600000).toISOString()}}]
  const before=session.port.send,send=jest.spyOn(session.port,'send')
  send.mockImplementation((async(path:string,...rest:unknown[])=>path.startsWith('places?')?{ok:true,status:200,json:async()=>({data:{items}})}:(before as (...x:unknown[])=>unknown)(path,...rest)) as typeof session.port.send)
  const other='2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a77'
  jest.mocked(session.request).mockImplementation((async(path:string,_method?:string,body?:any)=>{
    if(!path.endsWith('/search'))throw Error('network')
    const all=mockResult(),[first]=all.items
    return body.cursor?{...all,nextCursor:null}:{...all,nextCursor:'n',items:[{...first,room:{...first.room,id:other,hotelId:other}}]}
  }) as typeof session.request)
  try{
    store.dispatch(search.actions.edit({...store.getState().search.localDraft,checkIn:'2090-06-25',checkOut:'2090-06-27',guests:'1'}))
    render(<Shell/>)
    await act(async()=>{})
    fireEvent.press(screen.getByLabelText('Sửa điểm đến'))
    fireEvent.changeText(screen.getByLabelText('Tìm địa điểm'),'intercon')
    const hotel=await screen.findByLabelText(/^InterContinental, Khách sạn/)
    await act(async()=>{fireEvent.press(hotel)})
    await waitFor(()=>expect(store.getState().browse).toMatchObject({page:'hotel',hotelFirst:true,origin:'start'}))
    const {result,roomId}=store.getState().browse
    expect(result!.items.find(x=>x.room.id===roomId)!.room.hotelId).toBe(hotelId)
    expect(store.getState().search.localDraft).toMatchObject({hotel:{id:hotelId},near:{label:'InterContinental'}})
    expect(JSON.stringify(jest.mocked(session.request).mock.calls)).not.toContain('"hotel":{')
    // Without dates the calendar comes next and keeps the hotel just picked.
    screen.unmount()
    await act(async()=>{store.dispatch(browse.actions.clear());store.dispatch(search.actions.reset())})
    render(<Shell/>);await act(async()=>{})
    fireEvent.press(screen.getByLabelText('Sửa điểm đến'))
    fireEvent.changeText(screen.getByLabelText('Tìm địa điểm'),'intercon')
    const again=await screen.findByLabelText(/^InterContinental, Khách sạn/)
    await act(async()=>{fireEvent.press(again)})
    // The calendar reads the prices of the room on sale.
    await waitFor(()=>expect(jest.mocked(session.request).mock.calls.some(([path])=>path.startsWith('rooms/'+mockRooms[0].id+'/calendar?month=2090-07'))).toBe(true))
    const days=screen.getAllByLabelText(/^\d{4}-\d\d-1[02]$/)
    fireEvent.press(days[0]);fireEvent.press(days[1])
    await act(async()=>{fireEvent.press(screen.getByLabelText('Áp dụng'))})
    expect(jest.mocked(session.sync).mock.calls.at(-1)![0]).toMatchObject({locationId:city.locationId,near:{label:'InterContinental'}})
  }finally{send.mockRestore();screen.unmount();store.dispatch(browse.actions.clear());store.dispatch(search.actions.reset());jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)}
})

describe('flash sale',()=>{
  const at=(minutes:number)=>new Date(Date.now()+minutes*60000).toISOString()
  const item=(i:number,extra={})=>({id:mockRooms[i].id,room:mockRooms[i],hotelName:'Khách sạn '+i,location:{id:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a11',label:'Đà Nẵng'},
    percentOff:30,originalNightlyVnd:1000000,nightlyFromVnd:700000,stayFrom:'2090-06-20',stayTo:'2090-07-20',nights:['2090-06-25'],quota:3,remaining:2,booked:false,...extra})
  const feed=()=>({serverTime:at(0),slots:[
    {startsAt:at(-60),endsAt:at(60),items:[item(0),item(1,{remaining:0}),item(2,{booked:true})]},{startsAt:at(60),endsAt:at(120),items:[item(3)]}]})
  const flashSale={id:mockRooms[0].id,percentOff:30,endsAt:at(60),originalTotalVnd:10,nights:[{date:'2090-06-25',originalTotalVnd:5}]}
  function serve(sale=true){
    jest.mocked(session.request).mockImplementation((async(path:string)=>{
      if(path==='flash-sales')return feed()
      if(path==='home')throw Error('network')
      if(path.includes('/calendar?'))return {roomId:mockRooms[0].id,month:path.slice(-7),percentOff:30,days:[
        {date:'2090-06-25',available:true,originalVnd:1000000,totalVnd:700000,flash:true,holiday:null,kind:'WEEKDAY'},
        {date:'2090-06-26',available:true,originalVnd:1270000,totalVnd:1270000,flash:false,holiday:'Lễ mẫu',kind:'HOLIDAY'},
        {date:'2090-06-27',available:false,originalVnd:900000,totalVnd:900000,flash:false,holiday:null,kind:'WEEKDAY'}]}
      const data=mockResult()
      return sale?{...data,items:data.items.map((x,i)=>i?x:{...x,price:{...x.price,flashSale}})}:data
    }) as typeof session.request)
  }
  const dates=(checkIn:string,checkOut:string)=>act(async()=>{store.dispatch(search.actions.edit({...store.getState().search.localDraft,checkIn,checkOut,guests:'1'}))})
  beforeEach(()=>session.privateCache.clear())
  afterEach(()=>{session.privateCache.clear();jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)})

  test('running slot shows places, upcoming slot cannot be opened',async()=>{
    serve()
    render(<Shell/>)
    expect(await screen.findByText('Còn 2/3 suất')).toBeTruthy()
    expect(screen.getByText('Kết thúc sau')).toBeTruthy()
    expect(screen.getByLabelText(/^Khách sạn 1,.*Đã hết suất/).props.accessibilityState.disabled).toBe(true)
    expect(screen.getByLabelText(/^Khách sạn 2,.*Bạn đã dùng suất/).props.accessibilityState.disabled).toBe(true)
    fireEvent.press(screen.getByText('Sắp mở'))
    expect(screen.getByText('Bắt đầu sau')).toBeTruthy()
    expect(screen.getByLabelText(/^Khách sạn 3,.*Mở bán lúc/).props.accessibilityState.disabled).toBe(true)
    // The coming price stays secret, for the eye and for a screen reader.
    expect(screen.getByText('xxx.000 ₫')).toBeTruthy()
    expect(screen.getByText('−xx%')).toBeTruthy();expect(screen.queryByText(/1\.000\.000/)).toBeNull();expect(screen.queryByLabelText(/^Khách sạn 3,.*30 phần trăm/)).toBeNull()
    expect(screen.queryByText(/700\.000/)).toBeNull();expect(screen.queryByLabelText(/^Khách sạn 3,.*700\.000/)).toBeNull()
  })
  test('the detail page lists one slot, hides the coming one, and a room opened there returns to it',async()=>{
    serve()
    render(<Shell/>)
    fireEvent.press(await screen.findByLabelText(/^Xem chi tiết Flash Sale khung/))
    expect(store.getState().browse.page).toBe('sale');expect(screen.queryByRole('tab',{name:'Trợ lý'})).toBeNull()
    expect(screen.getByText(/· 3 khách sạn$/)).toBeTruthy();expect(screen.getAllByText('−30%')).toHaveLength(3)
    fireEvent.press(screen.getByText('Sắp mở'))
    expect(screen.getByText(/· 1 khách sạn$/)).toBeTruthy();expect(screen.getByText('−xx%')).toBeTruthy()
    expect(screen.queryByText(/1\.000\.000|700\.000/)).toBeNull()
    expect(screen.getByLabelText(/^Khách sạn 3,.*Mở bán lúc/).props.accessibilityState.disabled).toBe(true)
    fireEvent.press(screen.getByText('Đang diễn ra'))
    await dates('2090-06-25','2090-06-27')
    await choose('2090-06-25','2090-06-27')
    await act(async()=>{fireEvent.press(screen.getByText('Áp dụng'))})
    expect(store.getState().browse.page).toBe('room')
    await act(async()=>{fireEvent.press(screen.getByLabelText('Quay lại'))})
    expect(store.getState().browse.page).toBe('sale')
    await act(async()=>{fireEvent.press(screen.getByLabelText('Quay lại'))})
    expect(store.getState().browse.page).toBe('start')
  })
  async function choose(from:string,to:string){
    await act(async()=>{fireEvent.press(screen.getByLabelText(/^Khách sạn 0,/))})
    fireEvent.press(screen.getByLabelText(from));fireEvent.press(screen.getByLabelText(to))
  }
  test('the calendar prices each night, then opens the room with both prices',async()=>{
    serve()
    render(<Shell/>)
    await screen.findByText('Còn 2/3 suất')
    // Dates already chosen still open the calendar, on the sale month.
    await dates('2090-08-25','2090-08-27')
    await choose('2090-06-25','2090-06-27')
    expect(screen.getByText('Tháng 6/2090')).toBeTruthy()
    for(const text of ['700k','1,27tr','Hết','Giá lễ: Lễ mẫu'])expect(screen.getByText(text)).toBeTruthy()
    expect(screen.getByText(/^Tạm tính 1\.970\.000/)).toBeTruthy()
    expect(screen.getByText(/^Flash Sale 1\/2 đêm · Tiết kiệm 300\.000/)).toBeTruthy()
    await act(async()=>{fireEvent.press(screen.getByText('Áp dụng'))})
    expect(session.sync).toHaveBeenCalledWith(expect.objectContaining({checkIn:'2090-06-25',checkOut:'2090-06-27'}),null)
    expect(store.getState().browse).toMatchObject({page:'room',roomId:mockRooms[0].id})
    expect(await screen.findByText('Flash Sale −30% · 1/2 đêm')).toBeTruthy()
    // Back returns to the home page the sale was opened from, not to a results page the guest never saw.
    await act(async()=>{fireEvent.press(screen.getByLabelText('Quay lại'))})
    expect(store.getState().browse.page).toBe('start')
    expect(await screen.findByText('Còn 2/3 suất')).toBeTruthy()
  })
  test('normal nights, sold out nights and a lost sale are explained',async()=>{
    serve(false)
    render(<Shell/>)
    await screen.findByText('Còn 2/3 suất')
    await choose('2090-06-26','2090-06-27')
    expect(screen.getByText(/không có đêm Flash Sale/)).toBeTruthy()
    fireEvent.press(screen.getByLabelText('2090-06-27'));fireEvent.press(screen.getByLabelText('2090-06-28'))
    expect(screen.getByText(/Có đêm đã hết phòng/)).toBeTruthy()
    fireEvent.press(screen.getByLabelText('2090-06-25'));fireEvent.press(screen.getByLabelText('2090-06-27'))
    await act(async()=>{fireEvent.press(screen.getByText('Áp dụng'))})
    expect(await screen.findByText(/Giá dưới đây là giá thường/)).toBeTruthy()
  })
})

describe('group combos',()=>{
  const combo={hotelName:'Khách sạn Nhóm',distanceToCenterKm:1.2,roomCount:2,guests:6,totalVnd:4000000,matched:[],
    rooms:[{room:{...mockRooms[0],capacity:3},quantity:2,guests:6,totalVnd:4000000}]}
  const serve=(items:'none'|'some')=>jest.mocked(session.request).mockImplementation((async(path:string)=>{
    if(path==='flash-sales'||path==='home')throw Error('network')
    const data=mockResult();return {...data,items:items==='none'?[]:data.items,combos:[combo]}
  }) as typeof session.request)
  afterEach(()=>{jest.mocked(session.request).mockImplementation((async()=>mockResult()) as typeof session.request)})
  async function search6(){
    render(<Shell/>)
    await edit({checkIn:'2090-06-25',checkOut:'2090-06-27',guests:'6'})
    await act(async()=>{fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))})
  }
  test('the red banner replaces the empty page and the whole combo goes to one quote after sign-in',async()=>{
    serve('none');await search6()
    expect(screen.getByText('Không có phòng đơn lẻ nào phù hợp cho 6 khách')).toBeTruthy()
    expect(screen.queryByText('Chưa có phòng đáp ứng các điều kiện này')).toBeNull()
    expect(screen.getByText('2 × Phòng Gỗ')).toBeTruthy();expect(screen.getByText(/^3 khách\/phòng/)).toBeTruthy()
    await act(async()=>{fireEvent.press(screen.getByText('Đặt combo 2 phòng'))})
    expect(store.getState().comparison.pending).toMatchObject({action:'quote',selectedRoomIds:[mockRooms[0].id],rooms:[{roomId:mockRooms[0].id,quantity:2}]})
  })
  test('a combo opens its hotel, which offers the combos of that hotel for one quote',async()=>{
    const base=jest.mocked(session.request).getMockImplementation(),hotelId=mockRooms[0].hotelId
    serve('none')
    const inner=jest.mocked(session.request).getMockImplementation()!
    jest.mocked(session.request).mockImplementation((async(path:string,...rest:unknown[])=>path.includes('/hotels/')?{contextRevision:1,rooms:[{room:mockRooms[0],offer:null}],combos:[combo]}:(inner as any)(path,...rest)) as typeof session.request)
    await search6()
    await act(async()=>{fireEvent.press(screen.getByLabelText('Xem Khách sạn Nhóm'))})
    expect(store.getState().browse).toMatchObject({page:'hotel',hotelFirst:true,card:{room:{hotelId}}})
    await waitFor(()=>expect(store.getState().browse.combos).toHaveLength(1))
    await act(async()=>{fireEvent.press(await screen.findByText('Đặt combo 2 phòng'))})
    expect(store.getState().comparison.pending).toMatchObject({action:'quote',rooms:[{roomId:mockRooms[0].id,quantity:2}]})
    if(base)jest.mocked(session.request).mockImplementation(base)
  })
  test('combos stay a second choice when a single room fits, and sorting searches again',async()=>{
    serve('some');await search6()
    expect(screen.queryByText(/^Không có phòng đơn lẻ/)).toBeNull();expect(screen.getByText('Hoặc ghép nhiều phòng')).toBeTruthy()
    await act(async()=>{fireEvent.press(screen.getByLabelText('Sắp xếp Tổng giá tăng dần'))})
    expect(session.sync).toHaveBeenLastCalledWith(expect.objectContaining({sort:'PRICE_ASC',guests:6}),null)
    expect(screen.getByLabelText('Sắp xếp Tổng giá tăng dần').props.accessibilityState.checked).toBe(true)
  })
})
test('results show the distance to the centre only when it is known, and can be sorted by it',async()=>{
  const {centerText}=require('../src/domain/catalog')
  expect([centerText(1.2),centerText(0.4,'Chợ Đà Lạt'),centerText(null),centerText(undefined)]).toEqual(['Cách trung tâm khoảng 1,2 km','Cách trung tâm (Chợ Đà Lạt) khoảng 0,4 km','',''])
  render(<Shell/>)
  await act(async()=>{})
  fireEvent.press(screen.getByText('Bộ lọc'))
  fireEvent.press(await screen.findByText('Gần trung tâm nhất'))
  await act(async()=>{fireEvent.press(screen.getByText('Áp dụng'))})
  await waitFor(()=>expect(store.getState().search.localDraft.filters?.sort).toBe('DISTANCE_ASC'))
})
test('a tap outside closes the keyboard first, then the sheet, without applying',async()=>{
  const {Keyboard}=require('react-native'),visible=jest.spyOn(Keyboard,'isVisible').mockReturnValue(true),dismiss=jest.spyOn(Keyboard,'dismiss').mockImplementation(()=>{})
  try{
    render(<Shell/>)
    await act(async()=>{})
    const before=store.getState().search.localDraft
    fireEvent.press(screen.getByLabelText('Sửa khách'))
    fireEvent.press(screen.getByLabelText('Thêm khách'))
    fireEvent.press(screen.getByTestId('outside',{includeHiddenElements:true}))
    expect(dismiss).toHaveBeenCalledTimes(1);expect(screen.getByText('Áp dụng')).toBeTruthy()
    visible.mockReturnValue(false)
    fireEvent.press(screen.getByTestId('outside',{includeHiddenElements:true}))
    expect(screen.queryByText('Áp dụng')).toBeNull()
    expect(store.getState().search.localDraft).toEqual(before)
  }finally{visible.mockRestore();dismiss.mockRestore()}
})
test('the filter sheet slides out before it closes, once, and keeps the choice',async()=>{
  jest.useFakeTimers()
  try{
    render(<Shell/>)
    await act(async()=>{})
    fireEvent.press(screen.getByText('Bộ lọc'))
    fireEvent(screen.getByTestId('slide-sheet'),'layout',{nativeEvent:{layout:{height:600}}})
    await act(async()=>{jest.advanceTimersByTime(400)})
    fireEvent.press(screen.getByLabelText('Bắt buộc Wi-Fi'))
    fireEvent.press(screen.getByText('Áp dụng'));fireEvent.press(screen.getByText('Hủy'))
    expect(screen.getByTestId('slide-sheet')).toBeTruthy()
    await act(async()=>{jest.advanceTimersByTime(400)})
    expect(screen.queryByTestId('slide-sheet')).toBeNull()
    expect(store.getState().search.localDraft.filters?.mandatory).toEqual(['wifi'])
  }finally{jest.useRealTimers()}
})
test('the guest limit is shown per room, with a range when the rooms differ',()=>{
  const {Amenities}=require('../src/features/search/components/Amenities'),room=(capacity:number)=>({capacity,attributes:[]})
  const view=render(<Amenities rooms={[room(4),room(2)]}/>)
  expect(view.getByText('Phòng tối đa 2–4 khách')).toBeTruthy()
  view.rerender(<Amenities rooms={[room(2),room(2)]}/>)
  expect(view.getByText('Phòng tối đa 2 khách')).toBeTruthy()
  const king={capacity:3,attributes:[{attribute:'double_bed',value:true}],beds:[{type:'KING',count:1},{type:'SOFA',count:1}]},twin={capacity:2,attributes:[],beds:[{type:'SINGLE',count:2}]}
  view.rerender(<Amenities rooms={[king]}/>)
  expect(view.getByText('1 giường King và 1 sofa giường')).toBeTruthy();expect(view.queryByText('Giường đôi')).toBeNull()
  view.rerender(<Amenities rooms={[king,twin]}/>)
  expect(view.getByText('Giường King, đơn, sofa giường')).toBeTruthy()
})

test('the city list follows every page the server sends',async()=>{
  const city=(n:number)=>({id:'139b691a-1e30-5734-83cf-32e30503cf'+n,label:'Thành phố '+n,timezone:'Asia/Ho_Chi_Minh'})
  const send=jest.spyOn(session.port,'send').mockImplementation((async(path:string)=>({ok:true,json:async()=>({data:path.includes('cursor=')?{items:[city(12)],nextCursor:null}:{items:[city(11)],nextCursor:'next'}})})) as unknown as typeof session.port.send)
  const {data}=await store.dispatch(catalog.endpoints.cities.initiate(undefined,{forceRefetch:true}))
  expect(data?.map(x=>x.label)).toEqual(['Thành phố 11','Thành phố 12'])
  expect(send.mock.calls.map(([path])=>path)).toEqual(['locations?limit=50','locations?limit=50&cursor=next'])
  send.mockRestore()
})
