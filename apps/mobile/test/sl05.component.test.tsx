import React from 'react'
import {act,render,screen,fireEvent,cleanup} from '@testing-library/react-native'
import {WeatherScreen} from '../src/features/weather/WeatherScreen'
import {WeatherEntry} from '../src/features/weather/WeatherEntry'
import {session} from '../src/core/session/native'
jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View,useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
jest.mock('../src/core/session/native',()=>({session:{generation:1,privateCache:new Map(),port:{uid:()=> 'A',send:jest.fn()}}}))
const send=session.port.send as jest.Mock
const x={kind:'stay' as const,id:'X',locationId:'a',version:1,checkIn:'2026-12-20',checkOut:'2026-12-21'}
const y={...x,id:'Y'}
const reply=(n:number)=>({ok:true,json:async()=>({data:{...x,contextRevision:null,source:'FIXTURE',timezone:'Asia/Ho_Chi_Minh',
  status:'STALE',coverage:'PARTIAL',freshness:'STALE',fetchedAt:'2026-12-16T02:00:00Z',
  days:[{date:x.checkIn,rainProbabilityPct:n,weatherCode:61,temperatureMinC:null,temperatureMaxC:null}],missingDates:[x.checkOut]}})})
const back=jest.fn()
afterEach(async()=>{await cleanup();session.privateCache.clear();send.mockReset()})
test('late X cannot replace Y, stale and partial coexist. Back dismisses read only view',async()=>{
  let finish!:(v:unknown)=>void
  send.mockImplementationOnce(()=>new Promise(r=>{finish=r})).mockResolvedValueOnce(reply(0))
  const ui=render(<WeatherScreen origin={x} back={back}/>)
  expect(screen.getByText('Đang tải dự báo…')).toBeTruthy()
  await act(async()=>{ui.rerender(<WeatherScreen origin={y} back={back}/>)})
  expect(await screen.findByText('0%')).toBeTruthy()
  await act(async()=>finish(reply(80)))
  expect(screen.queryByText('80%')).toBeNull()
  expect(screen.getByText(/Dữ liệu cũ.*Một số ngày/)).toBeTruthy()
  expect(screen.getByText('Chưa có dự báo cho ngày này')).toBeTruthy()
  fireEvent.press(screen.getByLabelText('Quay lại'));expect(back).toHaveBeenCalled()
  expect(send.mock.calls.every(c=>c[1]==='GET'&&!c[2]&&!c[3].Authorization)).toBe(true)
})
test('offline retry retains only matching data, reconnect loads and UID generation invalidates',async()=>{
  send.mockResolvedValueOnce(reply(30)).mockRejectedValueOnce(Error('network')).mockResolvedValueOnce(reply(70)).mockRejectedValueOnce(Error('network'))
  const ui=render(<WeatherScreen origin={x} back={back}/>)
  await screen.findByText('30%')
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText(/Mất kết nối/)
  expect(screen.getByText('30%')).toBeTruthy()
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText('70%')
  session.generation++
  await act(async()=>{ui.rerender(<WeatherScreen origin={x} back={back}/>)})
  await screen.findByText('Thử lại')
  expect(screen.queryByText('70%')).toBeNull()
})
test('no date never calls transport and returns to explicit editor',async()=>{
  const choose=jest.fn()
  render(<WeatherEntry origin={{...x,checkIn:null}} choose={choose}/>)
  fireEvent.press(screen.getByLabelText(/Xem thời tiết/))
  fireEvent.press(await screen.findByText('Chọn ngày'))
  expect(choose).toHaveBeenCalledTimes(1)
  expect(send).not.toHaveBeenCalled()
})

test('booking dates remain immutable, stay editing is explicit',async()=>{
  const choose=jest.fn()
  send.mockResolvedValue(reply(30))
  const ui=render(<WeatherScreen origin={{...x,kind:'booking'}} back={back} choose={choose}/>)
  await screen.findByText('30%')
  expect(screen.queryByText(/Sửa ngày|Đổi ngày/)).toBeNull()
  await act(async()=>{ui.rerender(<WeatherScreen origin={x} back={back} choose={choose}/>)})
  fireEvent.press(await screen.findByText('Sửa ngày của kỳ lưu trú'))
  expect(choose).toHaveBeenCalledTimes(1)
})

const unavailable=async()=>({ok:true,json:async()=>({data:{
  ...(await reply(42).json()).data,status:'ERROR',coverage:'NONE',freshness:'UNAVAILABLE',
  days:[],missingDates:[x.checkIn,x.checkOut],fetchedAt:null,sourceTime:null
}})})
test.each([429,503,'ERROR'])('transient %s keeps exact forecast and time without claiming offline',async fault=>{
  send.mockResolvedValueOnce(reply(42)).mockResolvedValueOnce(fault==='ERROR'?await unavailable():{ok:false,status:fault})
  render(<WeatherScreen origin={x} back={back}/>)
  await screen.findByText('42%')
  const stamp=screen.getByText(/Lấy lúc/).props.children
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText('42%')
  expect(screen.getByText(/Lấy lúc/).props.children).toEqual(stamp)
  expect(screen.queryByText(/Mất kết nối/)).toBeNull()
  expect(screen.getByText(/1\/2 ngày/)).toBeTruthy()
})
test.each([401,403,400,'source','identity','json'])('no cache on invalid response %s',async fault=>{
  const bad=await unavailable()
  const value=(await bad.json()).data
  send.mockResolvedValueOnce(reply(42)).mockResolvedValueOnce(typeof fault==='number'?{ok:false,status:fault}:
    {ok:true,json:async()=>{if(fault==='json')throw SyntaxError()
      return {data:{...value,...(fault==='source'?{source:'OPEN_METEO'}:{locationId:'other'})}}}})
  render(<WeatherScreen origin={x} back={back}/>)
  await screen.findByText('42%')
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText('Thử lại')
  expect(screen.queryByText('42%')).toBeNull()
})
test.each([y,{...x,version:2},{...x,mode:'OPEN_METEO' as const},{...x,checkOut:'2026-12-22'}])('503 never borrows other key %j',async other=>{
  send.mockResolvedValueOnce(reply(65)).mockResolvedValueOnce({ok:false,status:503})
  const ui=render(<WeatherScreen origin={x} back={back}/>)
  await screen.findByText('65%')
  ui.rerender(<WeatherScreen origin={other} back={back}/>)
  await screen.findByText('Thử lại')
  expect(screen.queryByText('65%')).toBeNull()
})
test('entry reads exact result on dismissal without background requests',async()=>{
  send.mockResolvedValueOnce(reply(33))
  const ui=render(<WeatherEntry origin={x}/>)
  expect(screen.getByText('Xem dự báo')).toBeTruthy()
  expect(send).not.toHaveBeenCalled()
  fireEvent.press(screen.getByLabelText(/Xem thời tiết/))
  await screen.findByText('33%')
  fireEvent.press(screen.getByLabelText('Quay lại'))
  expect(screen.getByText(/1\/2 ngày/)).toBeTruthy()
  ui.rerender(<WeatherEntry origin={y}/>)
  expect(screen.getByText('Xem dự báo')).toBeTruthy()
  expect(send).toHaveBeenCalledTimes(1)
})
test('fresh forecast becomes stale only after service error, retry restores fresh data',async()=>{
  const fresh=async(n:number)=>({ok:true,json:async()=>({data:{...(await reply(n).json()).data,status:'PARTIAL',freshness:'FRESH'}})})
  send.mockResolvedValueOnce(await fresh(55)).mockResolvedValueOnce(await unavailable()).mockResolvedValueOnce(await fresh(60))
  render(<WeatherScreen origin={x} back={back}/>)
  await screen.findByText('55%')
  expect(screen.queryByText(/Dự báo cũ/)).toBeNull()
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText(/Dự báo cũ/)
  expect(screen.getByText('55%')).toBeTruthy()
  fireEvent.press(screen.getByText('Tải lại'))
  await screen.findByText('60%')
  expect(screen.queryByText(/Dự báo cũ/)).toBeNull()
})
test('LVA06 paired profile rejects late fixture and isolates live on return to fixture',async()=>{
  const old=process.env.EXPO_PUBLIC_WEATHER_SOURCE
  const live=async(n:number)=>({ok:true,json:async()=>({data:{...(await reply(n).json()).data,source:'OPEN_METEO'}})})
  let finish!:(r:unknown)=>void
  try{
    process.env.EXPO_PUBLIC_WEATHER_SOURCE='FIXTURE'
    send.mockImplementationOnce(()=>new Promise(r=>{finish=r})).mockResolvedValueOnce(await live(66)).mockResolvedValueOnce(await live(80))
    const ui=render(<WeatherScreen origin={x} back={back}/>)
    process.env.EXPO_PUBLIC_WEATHER_SOURCE='OPEN_METEO'
    ui.rerender(<WeatherScreen origin={x} back={back}/>)
    await screen.findByText('66%')
    expect(screen.getByText('Open-Meteo')).toBeTruthy()
    await act(async()=>finish(reply(45)))
    expect(screen.queryByText('45%')).toBeNull()
    process.env.EXPO_PUBLIC_WEATHER_SOURCE='FIXTURE'
    ui.rerender(<WeatherScreen origin={x} back={back}/>)
    await screen.findByText('Thử lại')
    expect(screen.queryByText('66%')).toBeNull()
    expect(screen.queryByText('80%')).toBeNull()
  }finally{
    if(old===undefined)delete process.env.EXPO_PUBLIC_WEATHER_SOURCE
    else process.env.EXPO_PUBLIC_WEATHER_SOURCE=old
  }
})
test.each(['room','hotel','stay','booking','public'] as const)('LVA06 profile never accepts a fixture for live %s',async kind=>{
  send.mockResolvedValueOnce(reply(31))
  render(<WeatherScreen origin={{...x,kind,mode:'OPEN_METEO'}} back={back}/>)
  await screen.findByText('Thử lại')
  expect(screen.queryByText('31%')).toBeNull()
})
