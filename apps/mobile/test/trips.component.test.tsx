import React from 'react'
import {Linking} from 'react-native'
import {act,fireEvent,render,screen} from '@testing-library/react-native'
import {session} from '../src/core/session/native'
import {calendarUrl,orderOf,routeUrl,type TripItem,type TripPlace} from '../src/domain/trip'
import {SaveTrip} from '../src/features/trips/SaveTrip'
import {TripList} from '../src/features/trips/TripList'
import {TripPage} from '../src/features/trips/TripPage'

const mockReplace=jest.fn()
jest.mock('expo-router',()=>({useRouter:()=>({replace:mockReplace})}))
jest.mock('../src/core/session/native',()=>({session:{privateCache:new Map(),generation:0,request:jest.fn(),user:{kind:'REGISTERED'},port:{uid:()=>'a'}}}))
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
const request=session.request as unknown as jest.Mock
const place=(id:string,name:string):TripPlace=>({id,name,address:'Đà Lạt',latitude:11.9,longitude:108.4,priceMinVnd:0,priceMaxVnd:0,images:[]})
const item=(p:TripPlace|null,start:string,kind:TripItem['kind']='ATTRACTION',notes:string[]=[]):TripItem=>({kind,start,end:start.slice(0,3)+'45',travelMinutes:10,distanceKm:1,place:p,reasons:[],notes})
const saved=(version=1,title='Đà Lạt 2 ngày 1 đêm')=>({id:'t',title,version,plan:{label:'Đà Lạt',checkIn:'2027-01-12',checkOut:'2027-01-13',guests:2,lodging:{hotelName:'Nhà Gỗ'},warnings:[],weather:{source:'OPEN_METEO',status:'COVERED'},
  costs:{lodgingVnd:900000,extraMinVnd:0,extraMaxVnd:0,unknownPrices:0,budgetTotalVnd:null},
  days:[{date:'2027-01-12',rainProbabilityPct:20,items:[item(null,'14:00','CHECK_IN'),item(place('p1','Hồ'),'15:00'),item(place('p2','Chùa'),'16:00','ATTRACTION',['CLOSED_THEN'])]},{date:'2027-01-13',rainProbabilityPct:null,items:[item(place('p3','Chợ'),'08:00')]}]}})
const press=(label:string|RegExp)=>act(async()=>{fireEvent.press(screen.getByLabelText(label))})
let open:jest.SpyInstance
beforeEach(()=>{request.mockReset();mockReplace.mockReset();session.privateCache.clear();(session as any).user={kind:'REGISTERED'};open=jest.spyOn(Linking,'openURL').mockResolvedValue(true as never);open.mockClear()})

test('calendar and route links carry the right day, zone and stops',()=>{
  const {plan}=saved(),url=new URL(calendarUrl('2027-01-12',plan.days[0].items[1]))
  expect(url.searchParams.get('dates')).toBe('20270112T150000/20270112T154500');expect(url.searchParams.get('ctz')).toBe('Asia/Ho_Chi_Minh')
  expect(url.searchParams.get('text')).toBe('Hồ');expect(routeUrl(plan.days[0])).toContain('origin=11.9%2C108.4');expect(routeUrl(plan.days[1])).toBeNull()
})
test('an answer is saved by its id and opens; a guest signs in first',async()=>{
  request.mockRejectedValueOnce(Error('network')).mockResolvedValueOnce(saved())
  const view=render(<SaveTrip turnId="turn"/>)
  await press('Lưu lịch trình');expect(screen.getByText(/Chưa lưu được/)).toBeTruthy()
  await press('Lưu lịch trình');expect(request).toHaveBeenLastCalledWith('trips','POST',{turnId:'turn'})
  await press('Mở lịch trình đã lưu');expect(mockReplace).toHaveBeenCalledWith({pathname:'/trips/[id]',params:{id:'t',from:'chat'}})
  view.unmount();session.privateCache.clear();request.mockClear();(session as any).user={kind:'GUEST'}
  render(<SaveTrip turnId="turn"/>);await press('Lưu lịch trình')
  expect(mockReplace).toHaveBeenLastCalledWith('/auth/login');expect(request).not.toHaveBeenCalled()
})
test('the list opens a trip, or points to the assistant when empty',async()=>{
  request.mockResolvedValueOnce({items:[{id:'t',title:'Chuyến 1',label:'Đà Lạt',checkIn:'2027-01-12',checkOut:'2027-01-13',guests:2,places:3,coverImageId:null}]})
  const view=render(<TripList/>);fireEvent.press(await screen.findByLabelText('Mở lịch trình Chuyến 1'))
  expect(mockReplace).toHaveBeenCalledWith({pathname:'/trips/[id]',params:{id:'t',from:'trips'}})
  view.unmount();session.privateCache.clear();request.mockResolvedValueOnce({items:[]})
  render(<TripList/>);fireEvent.press(await screen.findByLabelText('Nhờ Trợ lý lên lịch'));expect(mockReplace).toHaveBeenLastCalledWith('/(tabs)/assistant')
})
test('the guest reorders, moves, adds and removes, then the server answers with new times',async()=>{
  request.mockResolvedValueOnce(saved())
  render(<TripPage id="t" back={jest.fn()}/>)
  await screen.findByText('Hồ');expect(screen.getByText('Không mở cửa vào giờ này')).toBeTruthy()
  await press('Sửa lịch trình')
  await press('Đưa Chùa lên trước');await press('Chuyển Hồ sang ngày 2')
  request.mockResolvedValueOnce({items:[{kind:'ATTRACTION',place:place('p4','Thác')},{kind:'ATTRACTION',place:place('p3','Chợ')}]})
  await press('Thêm điểm đến');expect(screen.queryByLabelText('Thêm Chợ')).toBeNull()
  await press('Thêm Thác');await press('Bỏ Chùa')
  expect(request).toHaveBeenCalledTimes(2)
  fireEvent.changeText(screen.getByLabelText('Tên lịch trình'),'  ');await press('Lưu thay đổi');expect(screen.getByText('Hãy đặt tên cho lịch trình.')).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Tên lịch trình'),' Đi  chơi ')
  request.mockResolvedValueOnce(saved(2,'Đi chơi'));await press('Lưu thay đổi')
  expect(request).toHaveBeenLastCalledWith('trips/t','PUT',{expectedVersion:1,title:'Đi chơi',days:[['p4'],['p3','p1']]})
  expect(screen.getByText('Đã lưu và tính lại giờ.')).toBeTruthy();expect(orderOf(saved().plan)).toEqual([['p1','p2'],['p3']])
})
test('a stale edit shows the newer trip, the calendar file opens and delete asks first',async()=>{
  const back=jest.fn();request.mockResolvedValueOnce(saved())
  render(<TripPage id="t" back={back}/>);await screen.findByText('Hồ')
  await press('Sửa lịch trình');request.mockRejectedValueOnce(Error('VERSION_STALE')).mockResolvedValueOnce(saved(3,'Bản mới'))
  await press('Lưu thay đổi');expect(screen.getByText('Bản mới')).toBeTruthy();expect(screen.getByText(/sửa trên máy khác/)).toBeTruthy()
  request.mockResolvedValueOnce({path:'/api/v1/trips/calendar/k'});await press('Thêm vào lịch')
  expect(open.mock.calls.at(-1)[0]).toMatch(/\/api\/v1\/trips\/calendar\/k$/)
  await press('Xóa lịch trình');expect(request).toHaveBeenCalledTimes(4)
  request.mockResolvedValueOnce({ok:true});await press('Xóa lịch trình')
  expect(request).toHaveBeenLastCalledWith('trips/t','DELETE');expect(back).toHaveBeenCalled()
})
