import {bookings} from './src/sl04/data'
import React from 'react'
import {act,render,fireEvent,screen,waitFor,within} from '@testing-library/react-native'
import {store,catalog,comparison,search,browse} from './src/sl01/state'
afterEach(()=>{store.dispatch(browse.actions.clear());store.dispatch(catalog.util.resetApiState());store.dispatch(search.actions.reset());store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}));store.dispatch(comparison.actions.remember(null))})
import Screen from './src/sl01/Shell'
import {TabBar} from './src/sl01/TabBar'
// The root layout draws the bar next to the active route.
const Shell=(props:React.ComponentProps<typeof Screen>)=><><Screen {...props}/><TabBar/></>
import {session} from './src/sl01/native'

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
  session.context=undefined
  jest.mocked(session.sync).mockImplementation(async criteria=>{
    session.context={id:'context',revision:1,criteria,scope:require('./src/sl01/session').blankScope}
  })
})
async function openResults(count=4){
  fireEvent.press(screen.getByText('Nhập chi tiết'))
  fireEvent.changeText(screen.getByLabelText('Nhận phòng'),'2090-06-25')
  fireEvent.changeText(screen.getByLabelText('Trả phòng'),'2090-06-27')
  fireEvent.changeText(screen.getByLabelText('Số khách'),'1')
  await act(async()=>{fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))})
  expect(screen.getByText(new RegExp(count+" phòng"))).toBeTruthy()
}
jest.mock('socket.io-client',()=>({io:()=>({on(){return this},disconnect(){}})}))
const replace=jest.fn()
jest.mock('expo-router',()=>({useRouter:()=>({replace:mockRoute})}))
function mockRoute(url:string){replace(url)}
jest.mock('./src/sl01/native',()=>({
  hydrate:jest.fn(async()=>{}),
  session:{privateCache:new Map(),generation:0,clear:jest.fn(),request:jest.fn(async()=>mockResult()),port:{uid:()=> 'fixture',signOut:async()=>{},send:async(path:string)=>({ok:true,json:async()=>({data:path.startsWith('rooms/')?mockRooms.find(r=>path.endsWith(r.id)):path.startsWith('hotels/')?{
    id:mockRooms[0].hotelId,name:'Cơ sở mẫu',description:null,address:'Đà Lạt',location:{label:'Đà Lạt'},
    checkInTime:'14:00',checkOutTime:'12:00',roomIds:mockRooms.slice(0,2).map(room=>room.id)
  }:{items:[{id:'139b691a-1e30-5734-83cf-32e30503cf14'}]}})})},
    logout:jest.fn(async()=>true),sync:jest.fn(async()=>{}),login:jest.fn(async()=>{}),detach:jest.fn(async()=>true)}
}))
jest.mock('expo-notifications',()=>({getPermissionsAsync:async()=>({granted:false,status:'undetermined'})}))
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
  expect(replace).toHaveBeenCalledWith('/(tabs)/search')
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
  fireEvent.press(screen.getByText('Xem lại kết quả'))
  expect(screen.getAllByRole('checkbox').filter(x=>x.props.accessibilityState.checked)).toHaveLength(count)
  for(const room of rooms)expect(screen.getByLabelText(room).props.accessibilityState.checked).toBe(true)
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
  fireEvent.press(screen.getByText('Nhập chi tiết'))
  for(const [label,value] of Object.entries({'Nhận phòng':publicDraft.checkIn,'Trả phòng':publicDraft.checkOut,'Số khách':'4','Ngân sách toàn kỳ (₫)':'1800000'}))
    fireEvent.changeText(screen.getByLabelText(label),value)
  await act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  const guest=jest.mocked(session.sync).mock.calls.at(-1)?.[0]
  expect(guest?.guests).toBe(4)
  fireEvent.press(screen.getByText('Tài khoản'))
  home.unmount()
  const account=render(<Shell page="account"/>)
  await act(async()=>{})
  fireEvent.press(screen.getByText('Đăng nhập'))
  account.unmount()
  await authenticate(mode)
  expect(jest.mocked(session.login).mock.calls.at(-1)?.[3]).toEqual(guest)
  expect(replace).toHaveBeenLastCalledWith('/account')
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
  fireEvent.press(screen.getByText('Nhập chi tiết'))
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
  expect(screen.getByText('Xem báo giá')).toBeTruthy()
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

test('search CTA exposes required fields before transport',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  expect(screen.getByText('Chọn ngày nhận phòng.')).toBeTruthy()
  expect(screen.getByText('Chọn ngày trả phòng.')).toBeTruthy()
  expect(session.request).not.toHaveBeenCalled()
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
  await tap('Test 1')
  await tap('Xem thêm phòng')
  await tap('Thử tải thêm')
  await tap('Test 21')
  expect(store.getState().browse.result?.items).toHaveLength(21)
  expect(store.getState().comparison.resultSetId).toEqual(store.getState().browse.result?.resultSetId)
  await tap('So sánh · 2/3')
  await tap('Quay lại')
  await tap('Xem thêm phòng')
  expect(store.getState().browse.dirty).toBe(true)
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
  fireEvent.press(screen.getByText('Xem thêm phòng'))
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

test.each([['',''],['2090-06-25',''],['','2090-06-27']])('T04 save partial draft %s %s but block search',async(start,end)=>{
  render(<Shell/>)
  await act(async()=>{})
  fireEvent.press(screen.getByText('Nhập chi tiết'))
  fireEvent.changeText(screen.getByLabelText('Nhận phòng'),start)
  fireEvent.changeText(screen.getByLabelText('Trả phòng'),end)
  await act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  expect(session.sync).toHaveBeenCalledWith(expect.objectContaining({checkIn:start||null,checkOut:end||null}))
  expect(screen.getByText('Đã đồng bộ bản nháp.')).toBeTruthy()
  fireEvent.press(screen.getByRole('button',{name:'Tìm phòng'}))
  if(!start)expect(screen.getByText('Chọn ngày nhận phòng.')).toBeTruthy()
  if(!end)expect(screen.getByText('Chọn ngày trả phòng.')).toBeTruthy()
  expect(session.request).not.toHaveBeenCalled()
})

test('approved catalog image IDs map to their own room',()=>{
  const {photos}=require('./src/sl02/ui')
  const ids=require('../../packages/test-fixtures/data/Fixture_ID_Map.json')
  for(const key of ['A','B','C','D']){
    expect(photos[ids['IMG-'+key+'-01']].room).toBe(ids['ROOM-'+key])
  }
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

test('S08 registered identity, simulated settings and logout cancel then confirm',async()=>{
  const old=session.user
  session.user={kind:'REGISTERED',id:'demo',email:'owner@example.test'}
  try{
    render(<Shell page="account"/>)
    await act(async()=>{await Promise.resolve()})
    expect(screen.queryByText('O')).toBeNull()
    expect(screen.getByText('O',{includeHiddenElements:true})).toBeTruthy()
    expect(screen.getByText('owner@example.test')).toBeTruthy()
    expect(screen.getByText('Đã đăng nhập')).toBeTruthy()
    fireEvent.press(screen.getByText('Cài đặt thông báo'))
    expect(screen.getByText(/Chưa thay đổi quyền/)).toBeTruthy()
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

test.each(['home','chat','notifications','account'] as const)('one AppHeader on %s',async page=>{
  render(<Shell page={page}/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.getAllByText('TraVi')).toHaveLength(1)
  expect(screen.queryByRole('button',{name:'Tài khoản'})).toBeNull()
  expect(screen.getAllByRole('tab').map(x=>x.props.accessibilityLabel)).toEqual(['Tìm phòng','Trợ lý','Thông báo','Tài khoản'])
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
  await act(async()=>{fireEvent.press(screen.getByText(origin==='S04'?'Xem báo giá':'Báo giá · Phòng Gỗ'))})
  fireEvent.press(await screen.findByText('Đăng nhập'))
  expect(store.getState().comparison.pending?.selectedRoomIds).toEqual([mockRooms[0].id])
  view.unmount()
  const issue=jest.spyOn(require('./src/sl04/data'),'issueQuote').mockResolvedValue(undefined)
  try{
    session.user={id:'owner',kind:'REGISTERED',email:null}
    render(<Shell/>)
    await waitFor(()=>expect(issue).toHaveBeenCalledWith(mockRooms[0].id,expect.any(Function)))
    expect(store.getState().comparison.ids).toHaveLength(2)
    expect(store.getState().comparison.pending).toBeNull()
  }finally{issue.mockRestore();session.user=undefined}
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
  fixture.savePrivate=jest.fn()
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
    delete fixture.savePrivate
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

test('G1-F01 collapse after ACK unmounts inputs and preserves draft',async()=>{
  render(<Shell/>)
  await act(async()=>{})
  fireEvent.press(screen.getByText('Nhập chi tiết'))
  fireEvent.changeText(screen.getByLabelText('Số khách'),'3')
  await act(async()=>{fireEvent.press(screen.getByText('Lưu bản nháp'))})
  fireEvent.press(screen.getByText('Thu gọn'))
  expect(screen.queryByLabelText('Số khách')).toBeNull()
  fireEvent.press(screen.getByText('Nhập chi tiết'))
  expect(screen.getByLabelText('Số khách').props.value).toBe('3')
})

test('account tab returns to S01 after a transaction left an old detail underneath',async()=>{
  store.dispatch(browse.actions.change({page:'room',dirty:true}))
  render(<Shell page="account"/>)
  await act(async()=>{await Promise.resolve()})
  fireEvent.press(screen.getByRole('tab',{name:'Tìm phòng'}))
  expect(store.getState().browse.page).toBe('start')
})

describe('tab switch after a verified start',()=>{
  const native=jest.requireMock('./src/sl01/native') as {hydrate:jest.Mock}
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
  test.each(['account','notifications','chat'] as const)('%s shows content at once while it revalidates',async page=>{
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
    render(<Shell page="notifications"/>)
    expect(native.hydrate).toHaveBeenCalledTimes(1)
    await act(async()=>{check.reject(Error('expired'))})
    expect(await screen.findByText('Đăng nhập để tiếp tục')).toBeTruthy()
  })
  test('lost connection found in the background is reported with retry',async()=>{
    await visit()
    const check=hold()
    render(<Shell page="notifications"/>)
    await act(async()=>{check.reject(Error('network'))})
    expect(await screen.findByText('Thử lại')).toBeTruthy()
  })
  test('another identity starts cold',async()=>{
    await visit()
    const check=hold()
    session.generation++
    render(<Shell page="notifications"/>)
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
  const {rememberPlaces,placeName,fold}=require('./src/sl01/places')
  const {meta}=require('./src/sl06/Presentation')
  const {draft}=require('./src/sl01/session')
  expect(placeName()).toBe('Đà Lạt')
  expect(placeName('other')).toBeUndefined()
  rememberPlaces([{id:'danang',label:'Đà Nẵng'}])
  expect(meta({...draft,locationId:'danang'})).toContain('Đà Nẵng')
  expect(fold('Đà Nẵng')).toContain(fold(' da nang'))
})
