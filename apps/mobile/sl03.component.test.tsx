import React from 'react'
import {render,screen,fireEvent,waitFor} from '@testing-library/react-native'
import {Stays,ChatContext} from './src/sl03/Stays'
import {session} from './src/sl01/native'
import {draft,blankScope} from './src/sl01/session'
import {store} from './src/sl01/state'

jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View}))
jest.mock('./src/sl01/native',()=>({session:{generation:1,user:{id:'A'},privateCache:new Map(),
  port:{uid:()=> 'uidA',load:jest.fn(),save:jest.fn(async()=>{})},request:jest.fn(),sync:jest.fn()}}))
const criteria={...draft,checkIn:'2090-06-25',checkOut:'2090-06-27'}
const row={id:'fixture',criteria,label:'Kỳ mẫu',revision:2,candidateRoomIds:['r'],updatedAt:new Date().toISOString()}
const mount=()=>render(<Stays chat={jest.fn()} home={jest.fn()}/>)
beforeEach(()=>{jest.clearAllMocks();jest.mocked(session.request).mockRejectedValue(Error('network'))})
test('offline reads only current UID and saves a local draft without PATCH',async()=>{
  jest.mocked(session.port.load).mockResolvedValue(JSON.stringify({owner:'A',items:[row],time:Date.now()}))
  mount()
  fireEvent.press(await screen.findByText('Xem chi tiết'))
  fireEvent.press(await screen.findByText('Sửa kỳ lưu trú'))
  fireEvent.changeText(await screen.findByLabelText('Ngân sách toàn kỳ (₫)'),'2000000')
  fireEvent.press(screen.getByText('Giữ bản nháp'))
  await waitFor(()=>expect(session.port.save).toHaveBeenCalledWith('draft.uidA.fixture',expect.stringContaining('2000000')))
  expect(session.port.load).toHaveBeenCalledWith('stays.v1.uidA')
  expect(session.request).toHaveBeenCalledTimes(1)
  expect(session.sync).not.toHaveBeenCalled()
})
test('foreign cached owner never renders',async()=>{
  jest.mocked(session.port.load).mockResolvedValue(JSON.stringify({owner:'B',items:[row],time:Date.now()}))
  mount()
  await screen.findByText(/chưa có bản lưu/)
  expect(screen.queryByText('Kỳ mẫu')).toBeNull()
})
test('cancel deletion sends no mutation',async()=>{
  jest.mocked(session.request).mockResolvedValueOnce({items:[row],nextCursor:null}).mockResolvedValueOnce(row)
  mount()
  fireEvent.press(await screen.findByText('Xem chi tiết'))
  fireEvent.press(await screen.findByText('Xóa kỳ lưu trú'))
  fireEvent.press(screen.getByText('Hủy'))
  expect(screen.getByText('Kỳ mẫu')).toBeTruthy()
  expect(jest.mocked(session.request).mock.calls.some(c=>c[1]==='DELETE')).toBe(false)
})
test('assistant budget uses the same acknowledged context as form',async()=>{
  session.context={id:'ctx',revision:1,criteria,scope:{...blankScope,stayId:'fixture'}}
  jest.mocked(session.sync).mockImplementation(async value=>{session.context={...session.context!,criteria:value,revision:2}})
  render(<ChatContext home={jest.fn()}/>)
  fireEvent.changeText(screen.getByLabelText('Ngân sách toàn kỳ (₫)'),'3000000')
  fireEvent.press(screen.getByText('Áp dụng cho tìm phòng'))
  await screen.findByText(/Đã đồng bộ tiêu chí/)
  expect(store.getState().search.localDraft.budgetTotalVnd).toBe('3000000')
  expect(store.getState().search.serverContext?.revision).toBe(2)
})
