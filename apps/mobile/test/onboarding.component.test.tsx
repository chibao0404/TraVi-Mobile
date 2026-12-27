import React from 'react'
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react-native'
import {session} from '../src/core/session/native'
import {phoneOf} from '../src/domain/profile'
import {Onboarding} from '../src/features/onboarding/Onboarding'

const mockCities=Array.from({length:6},(_,i)=>({id:'2b0f7f0e-5f0a-4c62-9b0c-0d7c2f7f1a1'+i,label:'Nơi '+i,timezone:'Asia/Ho_Chi_Minh',coverImageId:null}))
jest.mock('../src/core/session/native',()=>({session:{privateCache:new Map(),generation:0,request:jest.fn(),
  port:{uid:()=>'a',send:jest.fn(async()=>({ok:true,json:async()=>({data:{items:mockCities}})}))}}}))
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
const empty={displayName:null,phone:null,cityIds:[],attributes:[],version:0}
const request=session.request as unknown as jest.Mock
const press=(label:string)=>act(async()=>{fireEvent.press(screen.getByLabelText(label))})
beforeEach(()=>{request.mockReset();request.mockResolvedValue(empty)})

test('phone numbers keep ten digits and accept the country code',()=>{
  expect(['','090 123 4567','+84 901234567','84901234567','12345','09012345678'].map(phoneOf)).toEqual([null,'0901234567','0901234567','0901234567',undefined,undefined])
})
test('answers are checked, kept across steps and saved once at the end',async()=>{
  const done=jest.fn(),leave=jest.fn()
  render(<Onboarding done={done} leave={leave}/>)
  fireEvent.press(await screen.findByLabelText('Tiếp tục'));expect(screen.getByText('Hãy nhập tên của bạn.')).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Họ và tên'),' An  Nguyễn ')
  fireEvent.changeText(screen.getByLabelText('Số điện thoại (không bắt buộc)'),'123')
  await press('Tiếp tục');expect(screen.getByText(/đủ 10 số/)).toBeTruthy()
  fireEvent.changeText(screen.getByLabelText('Số điện thoại (không bắt buộc)'),'+84901234567')
  await press('Tiếp tục')
  for(let i=0;i<6;i++)await press('Nơi '+i)
  expect(screen.getByText('Chọn tối đa 5 nơi.')).toBeTruthy()
  await press('Nơi 0');await press('Tiếp tục');await press('Quay lại')
  expect(screen.getByLabelText('Nơi 1').props.accessibilityState.checked).toBe(true)
  await press('Tiếp tục');expect(screen.queryByText(/khách|Mức giá|triệu/)).toBeNull();await press('Bàn làm việc')
  expect(request).toHaveBeenCalledTimes(1)
  request.mockRejectedValueOnce(Error('network'));await press('Hoàn tất')
  expect(screen.getByText(/Chưa lưu được/)).toBeTruthy();expect(done).not.toHaveBeenCalled()
  request.mockResolvedValueOnce({});await press('Hoàn tất')
  expect(request).toHaveBeenLastCalledWith('profile','PUT',{displayName:'An Nguyễn',phone:'0901234567',cityIds:mockCities.slice(1,5).map(x=>x.id),attributes:['desk'],expectedVersion:0})
  expect(done).toHaveBeenCalledTimes(1);expect(leave).not.toHaveBeenCalled()
})
test('skipping saves nothing, a stale save reloads the newer answers',async()=>{
  const leave=jest.fn(),view=render(<Onboarding done={jest.fn()} leave={leave}/>)
  fireEvent.press(await screen.findByLabelText('Để sau'));expect(leave).toHaveBeenCalled();expect(request).toHaveBeenCalledTimes(1);view.unmount()
  const done=jest.fn();request.mockReset()
  request.mockResolvedValueOnce({...empty,displayName:'Cũ',version:1}).mockRejectedValueOnce(Error('VERSION_STALE')).mockResolvedValueOnce({...empty,displayName:'Mới',version:2})
  render(<Onboarding done={done} leave={leave}/>)
  await screen.findByDisplayValue('Cũ')
  await press('Tiếp tục');await press('Tiếp tục');await press('Hoàn tất')
  await waitFor(()=>expect(screen.getByDisplayValue('Mới')).toBeTruthy())
  expect(screen.getByText(/sửa trên máy khác/)).toBeTruthy();expect(done).not.toHaveBeenCalled()
})
