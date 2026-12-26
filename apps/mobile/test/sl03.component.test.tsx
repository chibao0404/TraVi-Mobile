import React from 'react'
import {render,screen,fireEvent,waitFor} from '@testing-library/react-native'
import {Stays} from '../src/features/stays/Stays'
import {ChatContext} from '../src/features/stays/ChatContext'
import {session} from '../src/core/session/native'
import {draft} from '../src/domain/criteria'
import {blankScope} from '../src/core/session/session'
import {store} from '../src/data/store'

jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View,useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
jest.mock('../src/core/session/native',()=>({session:{stayContext:jest.fn(async(criteria,stayId)=>({criteria,scope:{stayId},id:'edit-context',revision:1})),pendingStay:async()=>null,async savePrivate(_u:string,_g:number,k:string,v:string){return this.port.save(k,v)},generation:1,user:{id:'A'},privateCache:new Map(),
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
  jest.mocked(session.request).mockResolvedValueOnce({items:[row],nextCursor:null}).mockResolvedValueOnce({name:'Room'}).mockResolvedValueOnce(row)
  mount()
  fireEvent.press(await screen.findByText('Xem chi tiết'))
  fireEvent.press(await screen.findByText('Xóa kỳ lưu trú'))
  expect(screen.getByTestId('confirm-dialog')).toBeTruthy()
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
test('F02 selected room on second page is reviewed without mutation',async()=>{
  const {selectedPage}=require('../src/data/selected-page')
  session.context={id:'c',revision:1,criteria,scope:blankScope}
  const room=(id:string)=>({id,hotelId:'31344ad8-ab42-52d0-bfd2-98576ad88e5f',name:'Gỗ',description:null,active:true,capacity:2,version:1,images:[],attributes:[],
    policy:{id:'0fcef5f4-e210-5f7c-9ed8-a052fd0eba83',version:1,summary:'Mẫu'}})
  const id='eba17cc8-d7f3-5907-9851-51972117b500'
  const page={contextRevision:1,resultSetId:'455edb93-60f6-4ede-a098-7737a6725430',expiresAt:new Date(Date.now()+60000).toISOString(),items:[],nextCursor:'page2'}
  jest.mocked(session.request).mockResolvedValueOnce(page).mockResolvedValueOnce({...page,nextCursor:null,items:[{
    room:room(id),hotelName:'Mẫu',availabilityCheckedAt:new Date().toISOString(),matched:[],unmatched:[],unknown:[],
    price:{currency:'VND',includesTaxAndFees:'YES',totalVnd:2,nights:[{date:criteria.checkIn,totalVnd:1},{date:'2090-06-26',totalVnd:1}]}}]})
  expect((await selectedPage(session.context,[id],()=>true)).items[0].room.id).toBe(id)
  expect(jest.mocked(session.request).mock.calls.map(c=>c[0])).toEqual(['contexts/c/search','contexts/c/search'])
})
test.each(['NOT_FOUND','FORBIDDEN'])('F05 detail %s never falls back to private cache',async code=>{
  jest.mocked(session.request).mockRejectedValueOnce(Error(code))
  render(<Stays stayId="eba17cc8-d7f3-5907-9851-51972117b501" home={jest.fn()} chat={jest.fn()}/>)
  await screen.findByText('Kỳ lưu trú không còn khả dụng.')
  expect(session.port.load).not.toHaveBeenCalled()
  expect(screen.queryByText('Kỳ mẫu')).toBeNull()
})
afterEach(()=>store.dispatch(require('../src/data/stays.api').staysApi.util.resetApiState()))
test('F03 S11 stale write compares latest, preserves draft, never auto-overwrites',async()=>{
  const item={...row,id:'eba17cc8-d7f3-5907-9851-51972117b501'}
  const latest={...item,revision:3,criteria:{...criteria,budgetTotalVnd:4000000}}
  session.context={id:'ctx',revision:2,criteria,scope:{...blankScope,stayId:item.id}}
  jest.mocked(session.port.load).mockResolvedValue(null)
  jest.mocked(session.sync).mockImplementation(async value=>{session.context={...session.context!,criteria:value,revision:3}})
  jest.mocked(session.request).mockResolvedValueOnce(item).mockResolvedValueOnce({items:[item],nextCursor:null})
    .mockResolvedValueOnce({name:'Room'}).mockRejectedValueOnce(Error('VERSION_STALE')).mockResolvedValueOnce(latest)
  render(<Stays stayId={item.id} editing home={jest.fn()} chat={jest.fn()}/>)
  fireEvent.changeText(await screen.findByLabelText('Ngân sách toàn kỳ (₫)'),'3000000')
  fireEvent.press(screen.getByText('Lưu thay đổi'))
  await screen.findByText('Bản mới trên máy chủ')
  expect(session.context?.id).toBe('ctx')
  expect(session.stayContext).toHaveBeenCalledWith(expect.objectContaining({budgetTotalVnd:3000000}),item.id)
  expect(screen.getByDisplayValue('3000000')).toBeTruthy()
  expect(jest.mocked(session.request).mock.calls.filter(x=>x[1]==='PATCH')).toHaveLength(1)
  fireEvent.press(screen.getByText('Bỏ nháp, dùng bản máy chủ'))
  await screen.findByDisplayValue('4000000')
  expect(jest.mocked(session.request).mock.calls.filter(x=>x[1]==='PATCH')).toHaveLength(1)
})

test('dirty offline Back keeps input until explicit discard',async()=>{
  jest.mocked(session.port.load).mockResolvedValue(JSON.stringify({owner:'A',items:[row],time:Date.now()}))
  mount()
  fireEvent.press(await screen.findByText('Xem chi tiết'))
  fireEvent.press(await screen.findByText('Sửa kỳ lưu trú'))
  fireEvent.changeText(await screen.findByLabelText('Ngân sách toàn kỳ (₫)'),'2345000')
  fireEvent.press(screen.getByLabelText('Quay lại'))
  fireEvent.press(screen.getByText('Tiếp tục sửa'))
  expect(screen.getByDisplayValue('2345000')).toBeTruthy()
  fireEvent.press(screen.getByLabelText('Quay lại'))
  fireEvent.press(screen.getByText('Rời màn hình'))
  expect(screen.queryByDisplayValue('2345000')).toBeNull()
})

test('O07 error keeps dialog, explicit retry waits for ACK',async()=>{
  const request=jest.mocked(session.request)
  request.mockResolvedValueOnce({items:[row],nextCursor:null}).mockResolvedValueOnce({name:'Room'}).mockResolvedValueOnce(row)
    .mockRejectedValueOnce(Error('network')).mockResolvedValueOnce({ok:true})
  mount()
  fireEvent.press(await screen.findByText('Xem chi tiết'))
  fireEvent.press(await screen.findByText('Xóa kỳ lưu trú'))
  fireEvent.press(screen.getByText('Xác nhận xóa'))
  await screen.findByText(/Chưa nhận được xác nhận/)
  expect(screen.getByTestId('confirm-dialog')).toBeTruthy()
  fireEvent.press(screen.getByText('Xác nhận xóa'))
  await screen.findByText('Chưa có kỳ lưu trú đã lưu')
  const calls=request.mock.calls.filter(c=>c[1]==='DELETE')
  expect(calls).toHaveLength(2)
  expect(calls[1]).toEqual(calls[0])
})
