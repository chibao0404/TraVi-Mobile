import React from 'react'
import {Provider} from 'react-redux'
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react-native'
import {session} from '../src/core/session/native'
import {store} from '../src/data/store'
import {support} from '../src/data/support.api'
import {noticeSchema} from '../src/domain/notice'
import {costLines} from '../src/domain/trip'
import {reason} from '../src/features/home/Suggestions'
import {StayChoices} from '../src/features/assistant/components/StayChoices'
import {WeatherAdvice} from '../src/features/assistant/components/WeatherAdvice'
import {Hero} from '../src/features/search/components/Hero'
import {WatchList} from '../src/features/price-watch/WatchList'
import {WatchToggle} from '../src/features/price-watch/WatchToggle'
import {BookingRequests} from '../src/features/requests/BookingRequests'
import {PartnerEntry} from '../src/features/requests/PartnerEntry'
import {PartnerInbox} from '../src/features/requests/PartnerInbox'
import {RequestDraft} from '../src/features/requests/RequestDraft'

const mockReplace=jest.fn()
jest.mock('expo-router',()=>({useRouter:()=>({replace:mockReplace})}))
jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
jest.mock('../src/core/session/native',()=>({session:{privateCache:new Map(),generation:1,request:jest.fn(),user:{kind:'REGISTERED'},port:{uid:()=>'a'}}}))
const request=session.request as unknown as jest.Mock
const show=(ui:React.ReactElement)=>render(<Provider store={store}>{ui}</Provider>)
const press=(label:string)=>act(async()=>{fireEvent.press(screen.getByLabelText(label))})
const watch={id:'w',roomId:'r',roomName:'Phòng Gỗ',hotelName:'Nhà Gỗ',locationId:'l',city:'Đà Lạt',checkIn:'2027-01-12',checkOut:'2027-01-14',startVnd:1000000,lastVnd:900000,roomsLeft:2}
const row=(more={})=>({id:'q',bookingId:'b',kind:'EARLY_CHECK_IN',message:'Mình đến lúc 10 giờ',context:['Tin trước'],status:'OPEN',reply:null,createdAt:'2027-01-01T00:00:00Z',answeredAt:null,...more})
beforeEach(()=>{request.mockReset();mockReplace.mockReset();(session as any).user={kind:'REGISTERED'}})
afterEach(async()=>{await cleanup();store.dispatch(support.util.resetApiState())})

test('a room is followed and unfollowed',async()=>{
  let items:any[]=[]
  request.mockImplementation(async(path,method)=>{if(method==='POST'){items=[watch];return watch}if(method==='DELETE')items=[];return {items}})
  show(<WatchToggle roomId="r" checkIn="2027-01-12" checkOut="2027-01-14"/>)
  await press('Theo dõi giá')
  expect(await screen.findByLabelText('Đang theo dõi giá')).toBeTruthy()
  expect(request).toHaveBeenCalledWith('price-watches','POST',{roomId:'r',checkIn:'2027-01-12',checkOut:'2027-01-14'})
  await press('Đang theo dõi giá')
  expect(await screen.findByLabelText('Theo dõi giá')).toBeTruthy()
})
test('a guest signs in before following a price',async()=>{
  (session as any).user={kind:'GUEST'}
  show(<WatchToggle roomId="r" checkIn="2027-01-12" checkOut="2027-01-14"/>)
  await press('Theo dõi giá')
  expect(mockReplace).toHaveBeenCalledWith('/auth/login');expect(request).not.toHaveBeenCalled()
})
test('the list shows the real move of the price and searches the same dates',async()=>{
  request.mockResolvedValue({items:[watch]})
  const search=jest.fn();show(<WatchList search={search}/>)
  expect(await screen.findByText(/^Giảm 100\.000/)).toBeTruthy();expect(screen.getByText('Còn 2 phòng · Chưa giữ phòng')).toBeTruthy()
  await press('Tìm lại Nhà Gỗ');expect(search).toHaveBeenCalledWith('l','Đà Lạt','2027-01-12','2027-01-14')
})
test('a draft leaves only on the button, once, and shows why it was refused',async()=>{
  const draft=row() as any
  request.mockImplementation(async(_path,method)=>{if(method==='POST')throw Error('BOOKING_CLOSED');return {items:[]}})
  show(<RequestDraft draft={draft} turnId="t"/>)
  await waitFor(()=>expect(request).toHaveBeenCalledTimes(1));expect(screen.getByText('• Tin trước')).toBeTruthy()
  expect(request.mock.calls.some(x=>x[1]==='POST')).toBe(false)
  await press('Gửi cho khách sạn');expect(await screen.findByText('Đơn này không nhận thêm yêu cầu loại này.')).toBeTruthy()
  request.mockImplementation(async(_path,method)=>method==='POST'?row():{items:[row()]})
  await press('Gửi cho khách sạn');expect(await screen.findByText('Đã gửi · Đang chờ trả lời')).toBeTruthy()
  expect(request).toHaveBeenCalledWith('bookings/b/requests','POST',{kind:'EARLY_CHECK_IN',message:'Mình đến lúc 10 giờ',turnId:'t'})
  expect(screen.queryByLabelText('Gửi cho khách sạn')).toBeNull()
})
test('booking detail lists answers and blocks a second open request of the same kind',async()=>{
  request.mockResolvedValue({items:[row(),row({id:'z',kind:'EXTRA_BED',status:'DECLINED',reply:'Hết giường phụ.'})]})
  show(<BookingRequests booking={{id:'b',status:'CONFIRMED'} as any} ended={false}/>)
  expect(await screen.findByText('Hết giường phụ.')).toBeTruthy()
  expect(screen.getByLabelText('Nhận phòng sớm').props.accessibilityState.disabled).toBe(true)
  await press('Trả phòng muộn');fireEvent.changeText(screen.getByLabelText('Nội dung yêu cầu'),' Trả lúc 14 giờ ')
  await press('Gửi cho khách sạn')
  expect(request).toHaveBeenCalledWith('bookings/b/requests','POST',{kind:'LATE_CHECK_OUT',message:'Trả lúc 14 giờ',turnId:null})
})
test('other accounts do not see the hotel inbox',async()=>{
  request.mockRejectedValue(Error('FORBIDDEN'));show(<PartnerEntry busy={false}/>)
  await waitFor(()=>expect(request).toHaveBeenCalled());expect(screen.queryByRole('button')).toBeNull()
})
test('a hotel account sees what waits, and an answer needs words',async()=>{
  request.mockResolvedValue({items:[{...row(),hotelName:'Nhà Gỗ',roomName:'Phòng Gỗ',checkIn:'2027-01-12',checkOut:'2027-01-14',guests:2,bookingStatus:'CONFIRMED'}]})
  show(<><PartnerEntry busy={false}/><PartnerInbox back={jest.fn()}/></>)
  expect(await screen.findByLabelText('Yêu cầu của khách · 1 đang chờ')).toBeTruthy()
  expect(screen.getByLabelText('Đồng ý').props.accessibilityState.disabled).toBe(true)
  fireEvent.changeText(screen.getByLabelText('Trả lời Nhận phòng sớm'),'Được bạn nhé');await press('Đồng ý')
  expect(request).toHaveBeenCalledWith('partner/requests/q/answer','POST',{accepted:true,reply:'Được bạn nhé'})
})
test('costs are split, older trips keep one line, and notices and advice are readable',()=>{
  const base={lodgingVnd:1000000,extraMinVnd:200000,extraMaxVnd:500000,unknownPrices:0,budgetTotalVnd:1400000}
  expect(costLines({...base,foodMinVnd:150000,foodMaxVnd:300000}).map(x=>x.name)).toEqual(['Tiền phòng','Ăn uống','Vé tham quan','Ngân sách','Vượt nếu chi ở mức cao'])
  expect(costLines({...base,budgetTotalVnd:null}).map(x=>x.name)).toEqual(['Tiền phòng','Ăn uống và vé'])
  const item={id:'1',title:'a',body:'b',at:'2027-01-01',unread:true,bookingId:null,weather:null}
  expect(noticeSchema.parse({items:[{...item,kind:'PRICE',stay:{roomId:'r',checkIn:'x',checkOut:'y'}},{...item,kind:'REQUEST',bookingId:'b',stay:null}],upcoming:[],unread:2}).items).toHaveLength(2)
  const choose=jest.fn()
  show(<StayChoices items={[{kind:'BOOKING',title:'Sen',checkIn:'2027-01-10',checkOut:'2027-01-12',ask:'a'},{kind:'TRIP',title:'Đà Lạt',checkIn:'2027-02-10',checkOut:'2027-02-12',ask:'b'}]} choose={choose}/>)
  fireEvent.press(screen.getByLabelText('Đà Lạt, Lịch trình · 10/02–12/02'));expect(choose).toHaveBeenCalledWith('b')
  screen.unmount()
  // Nearly every hotel has Wi-Fi, so it is never the reason on a card.
  const home={reasons:['PREFERENCE'],matched:['wifi'],location:{label:'Huế'}} as any
  expect(reason(home)).toBe('');expect(reason({...home,matched:['wifi','desk']})).toBe('Có bàn làm việc');expect(reason({...home,matched:['desk'],highlights:['Bể bơi','Spa','Gym']})).toBe('')
  show(<WeatherAdvice items={[{date:'2027-01-12',kind:'VISIT',title:'Ghé Bảo tàng',detail:'Trong nhà.',place:{name:'Bảo tàng',address:'Đà Lạt',latitude:1,longitude:2}}]}/>)
  expect(screen.getByText('Ghé Bảo tàng')).toBeTruthy();expect(screen.getByLabelText('Mở bản đồ Bảo tàng')).toBeTruthy()
})

test('a hotel photo opens over the whole screen and closes with the cross',()=>{
  const images=[1,2,3].map(n=>({id:'i'+n,roomId:'r',version:1,alt:'Ảnh số '+n})) as any
  show(<Hero images={images} inset={16} back={jest.fn()}/>)
  expect(screen.queryByLabelText('Đóng ảnh toàn màn hình')).toBeNull()
  fireEvent.press(screen.getByRole('imagebutton',{name:'Ảnh số 2'}))
  expect(screen.getByLabelText('Ảnh 2 trên 3')).toBeTruthy()
  fireEvent.press(screen.getByLabelText('Chuyển đến ảnh 3'))
  expect(screen.getByLabelText('Ảnh 3 trên 3')).toBeTruthy()
  fireEvent.press(screen.getByLabelText('Đóng ảnh toàn màn hình'))
  expect(screen.queryByLabelText('Đóng ảnh toàn màn hình')).toBeNull()
  // The page behind shows the photo the guest stopped at.
  expect(screen.getByLabelText('Xem ảnh 3 trên 3').props.accessibilityState).toMatchObject({selected:true})
})
