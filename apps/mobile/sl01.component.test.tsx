import React from 'react'
import {act,render,fireEvent,screen,waitFor} from '@testing-library/react-native'
import {store,catalog,comparison,search} from './src/sl01/state'
afterEach(()=>{store.dispatch(catalog.util.resetApiState());store.dispatch(search.actions.reset());store.dispatch(comparison.actions.choose({ids:[],fingerprint:''}));store.dispatch(comparison.actions.remember(null))})
import Shell from './src/sl01/Shell'
import {session} from './src/sl01/native'

const replace=jest.fn()
jest.mock('expo-router',()=>({useRouter:()=>({replace:mockRoute})}))
function mockRoute(url:string){replace(url)}
jest.mock('./src/sl01/native',()=>({
  hydrate:jest.fn(async()=>{}),
  session:{port:{send:async()=>({ok:true,json:async()=>({data:{items:[{id:'139b691a-1e30-5734-83cf-32e30503cf14'}]}})})},
    login:jest.fn(async()=>{}),detach:jest.fn(async()=>true)}
}))
jest.mock('expo-notifications',()=>({getPermissionsAsync:async()=>({granted:false,status:'undetermined'})}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View}))

test('public shell → one selection → gate → Back → registration preserves the draft',async()=>{
  const view=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  fireEvent.changeText(screen.getByLabelText('Số khách'),'3')
  fireEvent.press(screen.getByLabelText('Phòng Gỗ'))
  fireEvent.press(screen.getByText('Lưu kỳ nghỉ'))
  expect(await screen.findByText('Đăng nhập để tiếp tục')).toBeTruthy()
  fireEvent.press(screen.getByText('Tiếp tục xem'))
  expect(screen.getByLabelText('Phòng Gỗ').props.accessibilityState.checked).toBe(true)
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
  await waitFor(()=>expect(session.login).toHaveBeenCalledWith(true,'guest@example.test',expect.any(String),expect.objectContaining({guests:3})))
  expect(replace).toHaveBeenCalledWith('/(tabs)/search')
})

test.each([0,1,2,3])('Back preserves %i selections across a return from account',async count=>{
  const view=render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  const rooms=['Phòng Gỗ','Phòng Sáng','Phòng Vườn'].slice(0,count)
  for(const room of rooms)fireEvent.press(screen.getByLabelText(room))
  fireEvent.press(screen.getByText('Tài khoản'))
  expect(replace).toHaveBeenCalledWith('/account')
  view.unmount()
  const account=render(<Shell page="account"/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
  fireEvent.press(screen.getByText('Tìm phòng'))
  expect(replace).toHaveBeenCalledWith('/(tabs)/search')
  account.unmount()
  render(<Shell/>)
  await act(async()=>{await Promise.resolve()})
  expect(screen.queryAllByText('Đang xử lý…')).toHaveLength(0)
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
