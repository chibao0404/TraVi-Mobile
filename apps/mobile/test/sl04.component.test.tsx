import React from 'react'
import {Provider} from 'react-redux'
import {act,cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react-native'
import {Transactions} from '../src/features/bookings/Transactions'
import {RecoveryCard} from '../src/features/bookings/components/RecoveryCard'
import {session} from '../src/core/session/native'
import {store} from '../src/data/store'
import {bookings} from '../src/data/bookings.api'
import {issueQuote} from '../src/data/issue-quote'

jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View,useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
const mockEvents:Record<string,()=>void>={}
jest.mock('socket.io-client',()=>({io:()=>({on(event:string,fn:()=>void){mockEvents[event]=fn;return this},disconnect(){}})}))
jest.mock('../src/core/session/native',()=>({session:{privateCache:new Map(),verifiedBookingUid:'A',generation:1,savePrivate:jest.fn(),port:{uid:()=> 'A',load:jest.fn(async()=>null)},request:jest.fn()}}))
const id='a'.repeat(36)
const row={id,roomId:'r',criteria:{checkIn:'2090-01-01',checkOut:'2090-01-02',guests:1},
  price:{totalVnd:123,nights:[{date:'2090-01-01',baseVnd:120,taxVnd:2,feeVnd:1,totalVnd:123}]},
  policy:{version:4,summary:'Chính sách mẫu'},contextRevision:7,status:'CONFIRMED',version:2,cancelAllowed:true,createdAt:'2026-01-01T00:00:00Z',updatedAt:new Date().toISOString(),
  checkInAt:'2090-01-01T07:00:00.000Z',checkOutAt:'2090-01-02T05:00:00.000Z'}
const open=jest.fn()
function mount(kind:'quote'|'booking',ttl=300000){
  ;(session.request as jest.Mock).mockImplementation(async(path,method,_body,_key,clock)=>{
    if(path.startsWith('rooms/'))throw Error('network')
    clock?.(new Date().toISOString())
    return {...row,expiresAt:new Date(Date.now()+ttl).toISOString(),...(method==='POST'?{status:'CANCELLED'}:{})}
  })
  render(<Provider store={store}><Transactions kind={kind} id={id} open={open} back={jest.fn()}/></Provider>)
}
afterEach(async()=>{await cleanup();store.dispatch(bookings.util.resetApiState())})
beforeEach(()=>{jest.mocked(session.port.load).mockResolvedValue(null);store.dispatch(bookings.util.resetApiState());jest.clearAllMocks()})
test('requires explicit policy consent and sends only snapshot references',async()=>{
  mount('quote')
  const button=await screen.findByText('Xác nhận đặt phòng')
  fireEvent.press(button)
  expect(open).not.toHaveBeenCalled()
  fireEvent.press(screen.getByRole('checkbox'))
  fireEvent.press(button)
  await waitFor(()=>expect(open).toHaveBeenCalledWith('result',id))
  expect(session.request).toHaveBeenCalledWith('bookings','POST',{quoteId:id,contextRevision:7,acceptedPolicyVersion:4},expect.any(String))
})
test('a combo quote lists every room and a new one asks for the same rooms',async()=>{
  mount('quote')
  const plain=jest.mocked(session.request).getMockImplementation()!,rooms=[{roomId:'r',name:'Phòng Ba',quantity:2,capacity:3,guests:6,totalVnd:123}]
  jest.mocked(session.request).mockImplementation((async(...args:Parameters<typeof plain>)=>({...await plain(...args) as object,rooms,criteria:{...row.criteria,guests:6}})) as typeof session.request)
  store.dispatch(bookings.util.invalidateTags(['Quote']))
  expect(await screen.findByText('2 × Phòng Ba · 6 khách')).toBeTruthy()
  expect(screen.getByText('1 đêm · 2 phòng · 6 khách')).toBeTruthy()
  const s=session as any;s.context={id:'ctx',revision:1,scope:{stayId:null}}
  await issueQuote('r',open,undefined,[{roomId:'r',quantity:2}])
  expect(session.request).toHaveBeenCalledWith('quotes','POST',expect.objectContaining({roomId:'r',rooms:[{roomId:'r',quantity:2}]}),expect.any(String))
  delete s.context
})
test('expired quote cannot submit',async()=>{
  mount('quote',-500)
  await screen.findByText('Báo giá đã hết hạn')
  fireEvent.press(screen.getByRole('checkbox'))
  fireEvent.press(screen.getByText('Xác nhận đặt phòng'))
  expect(session.savePrivate).not.toHaveBeenCalled()
})
test('O08 keep is side effect free and confirm uses displayed version',async()=>{
  mount('booking')
  fireEvent.press(await screen.findByText('Hủy đặt phòng'))
  fireEvent.press(await screen.findByText('Giữ đặt phòng'))
  expect(session.savePrivate).not.toHaveBeenCalled()
  fireEvent.press(screen.getByText('Hủy đặt phòng'))
  fireEvent.press(await screen.findByText('Xác nhận hủy'))
  await waitFor(()=>expect(session.request).toHaveBeenCalledWith('bookings/'+id+'/cancel','POST',{expectedVersion:2,reason:null},expect.any(String)))
})

function unresolved(){
  const intent={operation:'CREATE_BOOKING',key:'recover-intent-0001',body:{quoteId:id,contextRevision:7,acceptedPolicyVersion:4}}
  jest.mocked(session.port.load).mockResolvedValue(JSON.stringify(intent))
  jest.mocked(session.request).mockRejectedValue(Error('NOT_FOUND'))
  return intent
}
test('S09 opens recovery without posting',async()=>{
  unresolved()
  render(<RecoveryCard open={open}/>)
  fireEvent.press(await screen.findByText('Kiểm tra yêu cầu'))
  expect(open).toHaveBeenCalledWith('result')
  expect(session.request).not.toHaveBeenCalled()
})
test('S13 preserves replay after lookup 404',async()=>{
  const intent=unresolved()
  render(<Provider store={store}><Transactions kind="result" open={open} back={jest.fn()}/></Provider>)
  const check=await screen.findByText('Kiểm tra kết quả')
  expect(session.request).not.toHaveBeenCalled()
  fireEvent.press(check)
  await screen.findByText(/Chưa có kết quả chắc chắn/)
  expect(session.request).toHaveBeenCalledWith('booking-requests/'+intent.key+'?operation=CREATE_BOOKING')
  expect(session.request).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Gửi lại yêu cầu cũ')).toBeTruthy()
  expect(session.savePrivate).not.toHaveBeenCalled()
})

test('list refresh without socket replaces status and reconnect restores missing room metadata',async()=>{
  let state='CONFIRMED',online=false,reads=0
  ;(session.request as jest.Mock).mockImplementation(async(path:string)=>{
    if(path.startsWith('bookings?')){reads++;return {items:[{...row,status:state}],nextCursor:null}}
    if(!online)throw Error('network')
    if(path==='rooms/r')return {id:'r',name:'Phòng vừa tải',hotelId:'h',images:[],capacity:2}
    if(path==='hotels/h')return {id:'h',name:'Khách sạn vừa tải'}
    throw Error('unexpected')
  })
  render(<Provider store={store}><Transactions kind="list" open={open} back={jest.fn()}/></Provider>)
  await screen.findByText(/Đã xác nhận/)
  state='CANCELLED'
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText(/Đã hủy/)
  expect(reads).toBe(2)
  expect(screen.getAllByText('Xem chi tiết')).toHaveLength(1)
  online=true
  await act(async()=>mockEvents.connect())
  await screen.findByText('Phòng vừa tải')
  expect(reads).toBe(3)
  await act(async()=>mockEvents['booking.changed']())
  await waitFor(()=>expect(reads).toBe(4))
})
test('expired quote blocks reissue without valid context',async()=>{
  mount('quote',-1000)
  await screen.findByText('Báo giá đã hết hạn')
  expect(screen.getByText('Lấy báo giá mới')).toBeTruthy()
  fireEvent.press(screen.getByText('Lấy báo giá mới'))
  await screen.findByText('Nhu cầu đã thay đổi.')
  expect(session.savePrivate).not.toHaveBeenCalled()
})
test.each(['QUOTE_CHANGED','AVAILABILITY_CHANGED'])('stale POST %s blocks reuse',async code=>{
  mount('quote')
  fireEvent.press(await screen.findByRole('checkbox'))
  const original=(session.request as jest.Mock).getMockImplementation()!
  ;(session.request as jest.Mock).mockImplementation(async(...args)=>{
    if(args[0]==='bookings')throw Error(code)
    return original(...args)
  })
  fireEvent.press(screen.getByText('Xác nhận đặt phòng'))
  await screen.findByText('Tìm phòng khác')
  expect(!!screen.queryByText('Lấy báo giá mới')).toBe(code==='QUOTE_CHANGED')
  expect(screen.queryByRole('checkbox')).toBeNull()
})
test('replacement quote displays old and new, no inherited consent',async()=>{
  const old='b'.repeat(36)
  ;(session.request as jest.Mock).mockImplementation(async(path,method,_body,_key,clock)=>{
    if(path.startsWith('rooms/'))throw Error('network')
    clock?.(new Date().toISOString())
    return {...row,...(path.endsWith(old)?{id:old,policy:{version:2,summary:'Điều kiện trước'},price:{...row.price,totalVnd:110}}:{}),expiresAt:new Date(Date.now()+300000).toISOString()}
  })
  render(<Provider store={store}><Transactions kind="quote" id={id} previous={old} open={open} back={jest.fn()}/></Provider>)
  await screen.findByText('Báo giá cũ → mới')
  expect(screen.getByText(/Điều kiện trước/)).toBeTruthy()
  expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false)
})

test('foreground pending polls without socket events and stops on confirmation',async()=>{
  let reads=0
  ;(session.request as jest.Mock).mockImplementation(async(path:string)=>{
    if(path.startsWith('rooms/'))throw Error('network')
    if(path.endsWith('/requests'))return {items:[]}
    if(path.startsWith('bookings/'))return {...row,status:++reads===1?'PENDING':'CONFIRMED'}
    throw Error('unexpected')
  })
  render(<Provider store={store}><Transactions kind="booking" id={id} open={open} back={jest.fn()}/></Provider>)
  await screen.findByText(/Chờ xác nhận/)
  expect(reads).toBe(1)
  await screen.findByText(/Đã xác nhận/,{},{timeout:14000})
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10500))})
  expect(reads).toBe(2)
},30000)
test('expired quote refresh validates room, creates a different quote and never books',async()=>{
  const old={...row,contextId:'ctx',stayId:null,stayRevision:null}
  const fresh='b'.repeat(36)
  const lookup=jest.spyOn(require('../src/data/selected-page'),'selectedPage').mockResolvedValue({})
  ;(session as any).context={id:'ctx',revision:7,scope:{stayId:null}}
  ;(session.request as jest.Mock).mockImplementation(async(path,method,_body,_key,clock)=>{
    if(path.startsWith('rooms/'))throw Error('network')
    if(path==='me')return {kind:'REGISTERED'}
    clock?.(new Date().toISOString())
    return {...old,id:method==='POST'?fresh:id,expiresAt:new Date(Date.now()+(method==='POST'?300000:-2000)).toISOString()}
  })
  try{
    render(<Provider store={store}><Transactions kind="quote" id={id} open={open} back={jest.fn()}/></Provider>)
    fireEvent.press(await screen.findByText('Lấy báo giá mới'))
    await waitFor(()=>expect(open).toHaveBeenCalledWith('quote',fresh,id))
    expect(lookup).toHaveBeenCalledWith(session.context,['r'],expect.any(Function))
    expect(session.request).toHaveBeenCalledWith('quotes','POST',{contextId:'ctx',contextRevision:7,roomId:'r',stayId:null,expectedStayRevision:null},expect.any(String))
    expect((session.request as jest.Mock).mock.calls.filter(([p])=>p==='bookings')).toHaveLength(0)
  }finally{lookup.mockRestore();session.context=undefined}
})

test('S14 refresh is labeled without a second text CTA',async()=>{
  mount('booking')
  await screen.findByLabelText('Cập nhật trạng thái')
  expect(screen.queryByText('Cập nhật trạng thái')).toBeNull()
  expect(screen.getByRole('button',{name:'Hủy đặt phòng'})).toBeTruthy()
})

test.each(['CONFIRMED','CANCELLED','REJECTED'])('S14 policy and terminal CTA %s',async status=>{
  const snapshot={...row,status,cancelAllowed:false,cancelDeniedReason:'STRICT fixture'}
  jest.mocked(session.request).mockResolvedValue(snapshot as never)
  render(<Provider store={store}><Transactions kind="booking" id={id} open={open} back={jest.fn()}/></Provider>)
  await screen.findByLabelText('Cập nhật trạng thái')
  const entry=screen.queryByRole('button',{name:'Hủy đặt phòng'})
  if(status==='CONFIRMED'){
    expect(entry?.props.accessibilityState.disabled).toBe(true)
    expect(screen.getByText('STRICT fixture')).toBeTruthy()
  }else expect(entry).toBeNull()
  if(status==='REJECTED')expect(screen.getByText('Tìm phòng khác')).toBeTruthy()
})

test('reviewed scope determines quote pair even with identical criteria and late reads',async()=>{
  const set=(stayId:string|null)=>Object.assign(session,{origin:stayId?{id:stayId,revision:3}:undefined,context:{id:'ctx',scope:{stayId},revision:7}})
  const request=session.request as jest.Mock
  try{
    request.mockImplementation(async(path)=>path.startsWith('stays/')?{id:path.slice(6),revision:3}:{id,expiresAt:'later'})
    for(const stayId of ['X','Y',null]){
      set(stayId)
      await issueQuote('r',open)
      expect(request).toHaveBeenLastCalledWith('quotes','POST',{contextId:'ctx',contextRevision:7,roomId:'r',stayId,expectedStayRevision:stayId?3:null},expect.any(String))
    }
    request.mockClear()
    set('X')
    request.mockResolvedValueOnce({id:'X',revision:4})
    await expect(issueQuote('r',open)).rejects.toThrow('VERSION_STALE')
    request.mockImplementationOnce(async()=>{set('Y');return {id:'X',revision:3}})
    await expect(issueQuote('r',open)).rejects.toThrow('CONTEXT_STALE')
    expect(request.mock.calls.map(c=>c[0])).toEqual(['stays/X','stays/X'])
  }finally{Object.assign(session,{context:undefined,origin:undefined})}
})

test('a booking moves through its stages with the clock',()=>{
  const {progress}=require('../src/domain/stay-progress')
  // 14:00 on 29/12 to 12:00 on 31/12 in Vietnam.
  const b={status:'CONFIRMED',createdAt:'2026-12-25T07:00:00Z',checkInAt:'2026-12-29T07:00:00Z',checkOutAt:'2026-12-31T05:00:00Z'},at=(time:string,x=b)=>progress(x,Date.parse(time))
  expect(at('2026-12-27T07:00:00Z')).toMatchObject({phase:'UPCOMING',title:'Còn 2 ngày nữa là nhận phòng',done:.5})
  expect(at('2026-12-29T06:30:00Z')).toMatchObject({phase:'ARRIVAL',note:'Nhận phòng từ 14:00, còn 30 phút.'})
  expect(at('2026-12-29T07:00:00Z')).toMatchObject({phase:'STAYING',title:'Bạn đang trong kỳ nghỉ · Đêm 1/2',done:2/3})
  expect(at('2026-12-30T02:00:00Z')).toMatchObject({phase:'STAYING',title:'Bạn đang trong kỳ nghỉ · Đêm 2/2',note:'Trả phòng trước 12:00, 31/12 · Còn 1 ngày 3 giờ.'})
  expect(at('2026-12-31T04:59:00Z')).toMatchObject({phase:'DEPARTURE',title:'Hôm nay bạn trả phòng'})
  expect(at('2026-12-31T05:00:00Z')).toMatchObject({phase:'ENDED',done:1})
  expect(at('2026-12-27T07:00:00Z',{...b,status:'PENDING'})).toMatchObject({phase:'WAITING',done:0})
  for(const status of ['CANCELLED','REJECTED'])expect(at('2026-12-30T02:00:00Z',{...b,status})).toBeNull()
})
test('the booking page shows the stay while it runs and offers the next search after it',async()=>{
  const search=jest.fn(),hour=3600000,when=(h:number)=>new Date(Date.now()+h*hour).toISOString()
  const show=(from:number,to:number,extra={})=>{
    jest.mocked(session.request).mockImplementation((async(path:string,_m?:string,_b?:unknown,_k?:string,clock?:(t:string)=>void)=>{
      if(path.startsWith('rooms/'))throw Error('network')
      clock?.(new Date().toISOString())
      return path.endsWith('/requests')?{items:[]}:{...row,cancelAllowed:false,createdAt:when(-200),checkInAt:when(from),checkOutAt:when(to),...extra}
    }) as typeof session.request)
    store.dispatch(bookings.util.resetApiState())
    render(<Provider store={store}><Transactions kind="booking" id={id} open={open} back={jest.fn()} search={search}/></Provider>)
  }
  show(-30,40)
  expect(await screen.findByText(/^Đang lưu trú · #/)).toBeTruthy()
  expect(screen.getByText(/^Bạn đang trong kỳ nghỉ · Đêm/)).toBeTruthy()
  expect(screen.getByRole('progressbar',{name:'Tiến trình: Đang ở'}).props.accessibilityValue.now).toBeGreaterThan(66)
  screen.unmount()
  show(-60,-1)
  expect(await screen.findByText(/^Đã kết thúc · #/)).toBeTruthy()
  expect(screen.getByText('Kỳ lưu trú đã kết thúc')).toBeTruthy()
  expect(screen.queryByText('Hủy đặt phòng')).toBeNull()
  fireEvent.press(screen.getByText('Tìm phòng cho chuyến sau'));expect(search).toHaveBeenCalled()
  screen.unmount()
  show(-30,40,{status:'CANCELLED'})
  expect(await screen.findByText(/^Đã hủy · #/)).toBeTruthy();expect(screen.queryByRole('progressbar')).toBeNull()
})
