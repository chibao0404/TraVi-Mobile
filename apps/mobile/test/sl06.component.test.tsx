import React from 'react'
import {render,screen,fireEvent,waitFor,cleanup,act} from '@testing-library/react-native'
import {Assistant} from '../src/features/assistant/Assistant'
import {session} from '../src/core/session/native'
import {draft} from '../src/domain/criteria'
import {blankScope} from '../src/core/session/session'
import {store} from '../src/data/store'
import {search} from '../src/data/slices'
import {formOf} from '../src/domain/criteria'
jest.mock('@react-native-vector-icons/material-design-icons',()=>({MaterialDesignIcons:()=>null}))
jest.mock('react-native-safe-area-context',()=>({SafeAreaView:require('react-native').View,useSafeAreaInsets:()=>({top:0,right:0,bottom:0,left:0})}))
jest.mock('../src/core/session/native',()=>({session:{generation:1,startNew:jest.fn(),assistantDraft:'',privateCache:new Map(),port:{uid:()=> 'A'},request:jest.fn()}}))
const request=session.request as jest.Mock
const x={id:'X',revision:1,scope:blankScope,criteria:{...draft,checkIn:'2090-12-20',checkOut:'2090-12-22'}}
const answer={actions:[],roomCards:[],evidence:[],summary:'Kết quả kiểm tra',status:'ANSWER'}
const row={id:'turn',userText:'Câu hỏi',contextId:'X',contextRevision:1,state:'COMPLETED',response:answer}
const page=(item:any=row)=>({items:item?[item]:[],nextCursor:null})
const mount=(online=true)=>render(<Assistant online={online} feedback={null} home={jest.fn()} quote={jest.fn()} booking={jest.fn()}/>)
beforeEach(()=>{
 request.mockReset()
 session.context=x
 session.generation=1
 session.assistantDraft=''
 session.user={id:'A',kind:'GUEST',email:null}
 store.dispatch(search.actions.edit(formOf(x.criteria)))
})
afterEach(async()=>{await cleanup();session.privateCache.clear()})
test('offline does not queue or send',async()=>{
 mount(false)
 fireEvent.changeText(screen.getByLabelText('Nhập yêu cầu'),'tìm phòng')
 fireEvent.press(screen.getByLabelText('Gửi'))
 expect(await screen.findByText(/ngoại tuyến/)).toBeTruthy()
 expect(request).not.toHaveBeenCalled()
 expect(session.assistantDraft).toBe('tìm phòng')
})
test('O11 guest has current scope only',async()=>{
 request.mockResolvedValue(page(null))
 mount()
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
 fireEvent.press(screen.getByLabelText('Đổi ngữ cảnh'))
 expect(await screen.findByText('Xác nhận ngữ cảnh')).toBeTruthy()
 expect(request).toHaveBeenCalledTimes(1)
})
test('O11 registered sees authorized sources before confirming',async()=>{
 session.user={id:'A',kind:'REGISTERED',email:null}
 request.mockResolvedValueOnce(page(null)).mockResolvedValueOnce(page({id:'Y',label:'Kỳ đã lưu',criteria:x.criteria}))
   .mockResolvedValueOnce(page({id:'Z',status:'CONFIRMED',criteria:x.criteria}))
 mount()
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
 fireEvent.press(screen.getByLabelText('Đổi ngữ cảnh'))
 expect(await screen.findByText(/Kỳ đã lưu/)).toBeTruthy()
 expect(screen.getByText(/Đặt phòng #Z/)).toBeTruthy()
 expect(session.context).toBe(x)
})
test('reject late history from old UID generation',async()=>{
 let finish!:(page:unknown)=>void
 request.mockImplementationOnce(()=>new Promise(resolve=>finish=resolve))
 mount()
 session.generation++
 await act(async()=>finish(page()))
 expect(screen.queryByText('Câu hỏi')).toBeNull()
})
test('cancel uses original turn and waits for server',async()=>{
 request.mockResolvedValueOnce(page({...row,state:'PROCESSING',stage:'PLANNING',response:null}))
   .mockResolvedValueOnce({ok:true}).mockResolvedValueOnce(page({...row,state:'CANCELLED',response:null}))
 mount()
 fireEvent.press(await screen.findByText('Dừng'))
 expect(await screen.findByText('Đã dừng.')).toBeTruthy()
 expect(request).toHaveBeenCalledWith('assistant/turns/turn','DELETE')
})
test('erase requires explicit confirmation and never deletes stay',async()=>{
 let ack!:(reply:unknown)=>void
 request.mockResolvedValueOnce(page()).mockImplementationOnce(()=>new Promise(resolve=>ack=resolve))
 mount()
 fireEvent.press(await screen.findByLabelText('Xóa lịch sử'))
 expect(request).toHaveBeenCalledTimes(1)
 await waitFor(()=>expect(screen.getByText('Xóa lịch sử')).toBeEnabled())
 fireEvent.press(screen.getByText('Xóa lịch sử'))
 expect(request).toHaveBeenCalledTimes(2)
 expect(screen.getByText('Câu hỏi')).toBeTruthy()
 await act(async()=>{ack({ok:true})})
 await waitFor(()=>expect(screen.queryByText('Câu hỏi')).toBeNull())
 expect(request).toHaveBeenLastCalledWith('contexts/X/history','DELETE')
})
test('no proposal applied from old revision',async()=>{
 request.mockResolvedValueOnce(page({...row,contextRevision:0,response:{...answer,proposedPatch:{criteria:x.criteria}}}))
 mount()
 expect(await screen.findByText('Phản hồi theo tiêu chí cũ')).toBeTruthy()
 expect(screen.queryByText('Áp dụng thay đổi')).toBeNull()
 expect(request).toHaveBeenCalledTimes(1)
})
test('refused and degraded guidance carry no implicit transition',async()=>{
 request.mockResolvedValueOnce({items:['DEGRADED','REFUSED'].map((status,i)=>({...row,id:String(i),response:{...answer,status}})),nextCursor:null})
 mount()
 expect(await screen.findByText('Chưa có kết quả mới')).toBeTruthy()
 expect(screen.queryByText('Đặt phòng ngay')).toBeNull()
 expect(request).toHaveBeenCalledTimes(1)
})
test('foreign action cannot activate a booking evidence link',async()=>{
 session.context={...x,scope:{...blankScope,bookingId:'mine'}}
 request.mockResolvedValueOnce(page({...row,response:{...answer,evidence:[{id:'e',kind:'BOOKING',resourceId:'mine'}],actions:[{type:'OPEN_BOOKING',resourceId:'other'}]}}))
 mount()
 expect(await screen.findByText(answer.summary)).toBeTruthy()
 expect(screen.queryByText('Chi tiết đặt phòng')).toBeNull()
})
test('matched booking action is available for review',async()=>{
 session.context={...x,scope:{...blankScope,bookingId:'mine'}}
 request.mockResolvedValueOnce(page({...row,response:{...answer,evidence:[{id:'e',kind:'BOOKING',resourceId:'mine'}],actions:[{type:'OPEN_BOOKING',resourceId:'mine'}]}}))
 mount()
 expect(await screen.findByText('Chi tiết đặt phòng')).toBeTruthy()
})
test('POST ACK loss survives remount and only explicit retry uses the first payload',async()=>{
 let journal:string|null=null
 const port=session.port as any
 port.load=async()=>journal
 const write=jest.fn(async (_uid:string,_g:number,_key:string,value:string|null)=>{journal=value})
 const save=session.savePrivate
 session.savePrivate=write
 try{
   request.mockResolvedValueOnce(page(null)).mockRejectedValueOnce(new Error('network'))
   const chat=mount()
   await screen.findByText('Hôm nay anh muốn nghỉ ở đâu?')
   fireEvent.changeText(screen.getByLabelText('Nhập yêu cầu'),'Tìm phòng')
   fireEvent.press(screen.getByLabelText('Gửi'))
   await screen.findByText('Kiểm tra lại yêu cầu đã gửi')
   const first=request.mock.calls[1][2]
   expect(JSON.parse(journal!)).toEqual(first)
   chat.unmount()
   request.mockResolvedValueOnce(page(null)).mockRejectedValueOnce(new Error('NOT_FOUND'))
   mount()
   await waitFor(()=>expect(request).toHaveBeenCalledTimes(4))
   expect(request.mock.calls.filter(x=>x[1]==='POST')).toHaveLength(1)
   request.mockResolvedValueOnce({...row,id:first.turnId,userText:first.text})
   await act(async()=>{fireEvent.press(screen.getByText('Kiểm tra lại yêu cầu đã gửi'))})
   expect(request).toHaveBeenLastCalledWith('assistant/turns','POST',first)
   await waitFor(()=>expect(journal).toBeNull())
 }finally{delete port.load;session.savePrivate=save}
})
test('PATCH ACK loss reconciles only exact owner receipt, no second PATCH',async()=>{
 const criteria={...x.criteria,budgetTotalVnd:2500000,checkIn:null,checkOut:null}
 const p={proposalId:'p',baseRevision:1,requiresConfirmation:true,criteria}
 const line={...row,response:{...answer,proposedPatch:p}}
 const next={...x,revision:2,criteria}
 request.mockResolvedValueOnce(page(line)).mockRejectedValueOnce(Error('network')).mockResolvedValueOnce(next)
  .mockResolvedValueOnce({...line,response:{...answer,proposedPatch:{...p,appliedRevision:2}}})
 mount()
 fireEvent.press(await screen.findByText('Áp dụng thay đổi'))
 await waitFor(()=>expect(session.context).toEqual(next))
 expect(request.mock.calls.filter(c=>c[1]==='PATCH')).toHaveLength(1)
})
test('same revision on another context cannot publish history',async()=>{
 request.mockResolvedValueOnce(page({...row,contextId:'Y'}))
 mount()
 expect(await screen.findByText('Tải lại lịch sử')).toBeTruthy()
 expect(screen.queryByText('Câu hỏi')).toBeNull()
})
test('same active source closes without mutating or replacing history',async()=>{
 request.mockResolvedValueOnce(page())
 mount()
 await screen.findByText('Câu hỏi')
 fireEvent.press(screen.getByLabelText('Đổi ngữ cảnh'))
 fireEvent.press(await screen.findByText('Xác nhận ngữ cảnh'))
 await waitFor(()=>expect(screen.queryByText('Xác nhận ngữ cảnh')).toBeNull())
 expect(request).toHaveBeenCalledTimes(1)
 expect(session.context).toBe(x)
 expect(screen.getByText('Câu hỏi')).toBeTruthy()
})
for(const prompt of ['Tìm phòng phù hợp ngân sách','Ưu tiên phòng có bàn làm việc','Xem thời tiết kỳ lưu trú']){
 test('gesture prefill only '+prompt,async()=>{
  request.mockResolvedValueOnce(page(null))
  mount()
  fireEvent.press(await screen.findByText(prompt))
  expect(screen.getByLabelText('Nhập yêu cầu').props.value).toBe(prompt)
  expect(request).toHaveBeenCalledTimes(1)
  request.mockImplementationOnce(async(_path,_method,input)=>({...row,id:input.turnId,userText:input.text}))
  await act(async()=>{fireEvent.press(screen.getByLabelText('Gửi'))})
  expect(request).toHaveBeenCalledWith('assistant/turns','POST',expect.objectContaining({text:prompt,contextId:x.id}))
 })
}

// §105. Real Sheet submit, mocked HTTP boundary, no generated user turns.
const clarification=()=>({...row,createdAt:new Date().toISOString(),userText:'Tìm phòng, chưa biết ngày trả phòng',response:{...answer,
 status:'NEEDS_INPUT',summary:'Anh muốn trả phòng ngày nào?',actions:[{type:'EDIT_SEARCH',resourceId:row.id,label:'Xác nhận và tiếp tục'}]}})
for(const scenario of ['same','changed','absent','lost','stale','cancel','double','uid','429']){
 test('U06-06 '+scenario,async()=>{
   const turn=clarification()
   const initial=scenario==='absent'?{...x.criteria,checkIn:null,checkOut:null}:x.criteria
   session.context={...x,criteria:initial}
   store.dispatch(search.actions.edit(formOf(initial)))
   const change=scenario==='changed'||scenario==='absent'
   request.mockImplementation(async(path:string,method:string,body:any)=>{
     if(method==='PATCH'){
       if(scenario==='lost')throw Error('network')
       if(scenario==='429')throw Error('RATE_LIMITED')
       if(scenario==='uid')session.generation++
       return {...x,revision:change?2:1,criteria:body.criteria}
     }
     if(path.endsWith('/search'))return {resultSetId:'431cf08d-b014-4c5f-a51f-e65f739da153',contextRevision:change?2:1,expiresAt:new Date(Date.now()+30000).toISOString(),items:[],nextCursor:null}
     return page(scenario==='stale'&&path.endsWith('limit=1')?{...turn,id:'other'}:turn)
   })
   mount()
   fireEvent.press(await screen.findByText('Chọn ngày lưu trú'))
   if(scenario==='cancel')fireEvent.press(screen.getByText('Hủy'))
   else{
     if(change){
       if(scenario==='absent'){
         // Calendar opens on today's month, choose two valid days in next month.
         fireEvent.press(screen.getByLabelText('Tháng sau'))
         fireEvent.press(screen.getByText('5'))
         fireEvent.press(screen.getByText('7'))
       }else{
         fireEvent.press(screen.getByText('20'))
         fireEvent.press(screen.getByText('23'))
       }
     }
     const submit=screen.getByText('Xác nhận và tiếp tục')
     fireEvent.press(submit)
     if(scenario==='double')fireEvent.press(submit)
   }
   await act(async()=>{await new Promise(r=>setTimeout(r,20))})
   const ok=['same','changed','absent','double'].includes(scenario)
   expect(request.mock.calls.filter(v=>v[1]==='PATCH')).toHaveLength(['stale','cancel'].includes(scenario)?0:1)
   expect(request.mock.calls.filter(v=>v[0].endsWith('/search'))).toHaveLength(ok?1:0)
   expect(request.mock.calls.filter(v=>v[0]==='assistant/turns')).toHaveLength(0)
   expect(session.context?.revision).toBe(change?2:1)
   if(ok)expect(await screen.findByText('Chưa có phòng phù hợp với nhu cầu này.')).toBeTruthy()
   else expect(screen.queryByText(/Đã cập nhật nhu cầu tìm phòng/)).toBeNull()
 })
}
test('U06-05 expired is read only, restart explicitly allocates new context',async()=>{
 const old={...x,expiresAt:new Date(Date.now()-1000).toISOString()}
 session.context=old
 request.mockImplementation(async(path:string)=>path==='contexts'?{...x,id:'NEW'}:page(null))
 mount()
 expect(await screen.findByText('Ngữ cảnh đã hết hạn')).toBeTruthy()
 expect(screen.getByLabelText('Nhập yêu cầu').props.editable).toBe(false)
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
 fireEvent.press(screen.getByText('Bắt đầu lại'))
 await waitFor(()=>expect(session.context?.id).toBe('NEW'))
 expect(request.mock.calls.some(v=>v[0]==='assistant/turns')).toBe(false)
})
test('U06-05 same revision previous and prior criteria never imply expiry',async()=>{
 request.mockResolvedValue({items:[row,{...row,id:'previous'},{...row,id:'old',contextRevision:0}],nextCursor:null})
 mount()
 expect(await screen.findByText('Phản hồi trước đó')).toBeTruthy()
 expect(screen.getByText('Phản hồi theo tiêu chí cũ')).toBeTruthy()
 expect(screen.getByLabelText('Nhập yêu cầu').props.editable).toBe(true)
 expect(screen.queryByText('Ngữ cảnh đã hết hạn')).toBeNull()
})
test('L06-01 history never borrows current dates, guests or action authority',async()=>{
 const id='old-room'
 const response={...answer,resultSetId:'old',actions:[{type:'REVIEW_QUOTE',resourceId:id}],evidence:[{kind:'PRICE_PREVIEW'}],
   roomCards:[{room:{id,name:'Phòng cũ',attributes:[],images:[]},hotelName:'Cơ sở cũ',price:{totalVnd:1000000}}]}
 request.mockResolvedValue(page({...row,contextRevision:0,response}))
 mount()
 expect(await screen.findByText('Giá ghi nhận theo tiêu chí trước đó')).toBeTruthy()
 expect(screen.queryByText('Đặt phòng ngay')).toBeNull()
 expect(request).toHaveBeenCalledTimes(1)
})
test('an older hotel opens with its own dates, and the conversation then goes on with its own needs',async()=>{
 const id='00000000-0000-4000-8000-0000000000aa',hotelId='00000000-0000-4000-8000-0000000000bb',old={...x.criteria,guests:2,checkIn:'2090-11-01',checkOut:'2090-11-02'}
 const now={...x.criteria,guests:4},home=jest.fn()
 const room={id,hotelId,name:'Phòng cũ',description:null,version:1,capacity:2,active:true,attributes:[],images:[],policy:{id,version:1,summary:'Hủy'}}
 const card={room,hotelName:'Cơ sở cũ',availabilityCheckedAt:new Date().toISOString(),matched:[],unmatched:[],unknown:[],price:{currency:'VND',includesTaxAndFees:'YES',totalVnd:1000000,nights:[{date:'2090-11-01',totalVnd:1000000}]}}
 const actions=[{type:'OPEN_ROOM',resourceId:id,label:'Chi tiết'},{type:'REVIEW_QUOTE',resourceId:id,label:'Đặt phòng'}]
 const items=[{...row,id:'new',contextRevision:2},{...row,createdAt:new Date(Date.now()-3600000).toISOString(),contextRevision:1,criteria:old,response:{...answer,resultSetId:'s',roomCards:[card],actions}}]
 session.context={...x,revision:2,criteria:now}
 store.dispatch(search.actions.edit(formOf(now)))
 request.mockImplementation(async(path:string,method?:string,body?:any)=>{
   if(method==='PATCH')return {...session.context,revision:body.expectedRevision+1,criteria:body.criteria}
   if(path.endsWith('/search'))return {resultSetId:id,criteria:old,contextRevision:3,items:[card],nextCursor:null,expiresAt:new Date(Date.now()+300000).toISOString()}
   return {items,nextCursor:null}
 })
 const show=()=>render(<Assistant online feedback={null} home={home} quote={jest.fn()} booking={jest.fn()}/>)
 const view=show()
 expect(await screen.findByText('Kết quả đã cũ')).toBeTruthy()
 fireEvent.press(await screen.findByText('Chi tiết'))
 await waitFor(()=>expect(home).toHaveBeenCalled())
 expect(session.context?.criteria).toEqual(old)
 expect(store.getState().browse).toMatchObject({page:'room',roomId:id,fromChat:true})
 view.unmount();show()
 await waitFor(()=>expect(session.context?.criteria).toEqual(now))
 expect(session.context?.revision).toBe(4)
 expect(screen.queryByText(/Đã cập nhật nhu cầu tìm phòng/)).toBeNull()
 expect(await screen.findByText('Chi tiết')).toBeTruthy()
})
test('typing and the clock do not draw earlier answers again, and their buttons still use the newest state',async()=>{
 const views=jest.spyOn(require('../src/features/assistant/turn-view'),'turnView'),now=new Date().toISOString()
 const rows=Array.from({length:20},(_,i)=>({...row,id:'t'+i,userText:'Câu '+i,createdAt:now,criteria:x.criteria}))
 jest.useFakeTimers()
 try{
   request.mockResolvedValue({items:rows.slice().reverse(),nextCursor:null})
   mount()
   await screen.findByText('Câu 19')
   views.mockClear()
   for(const text of ['t','tì','tìm'])fireEvent.changeText(screen.getByLabelText('Nhập yêu cầu'),text)
   await act(async()=>{jest.advanceTimersByTime(11000)})
   expect(views).not.toHaveBeenCalled()
   request.mockImplementation(async(path:string,method?:string,body?:any)=>method==='POST'?{...row,id:body.turnId,userText:body.text,createdAt:now,state:'PROCESSING',stage:'PLANNING',response:null}:{...row,id:path.split('/').pop(),createdAt:now,state:'PROCESSING',stage:'PLANNING',response:null})
   await act(async()=>{fireEvent.press(screen.getByLabelText('Gửi'))})
   expect(await screen.findByText('Dừng')).toBeTruthy()
   // Only the answer that was the newest and the new question are drawn again.
   expect(new Set(views.mock.calls.map(c=>(c[0] as any).id)).has('t5')).toBe(false)
   views.mockClear()
   await act(async()=>{jest.advanceTimersByTime(6100)})
   // The question in progress shows its own steps. No answer above it moves.
   expect(views.mock.calls.filter(c=>/^t\d+$/.test((c[0] as any).id))).toEqual([])
 }finally{jest.useRealTimers();views.mockRestore()}
})
describe('a suggested hotel always opens',()=>{
 const id='00000000-0000-4000-8000-0000000000aa',hotelId='00000000-0000-4000-8000-0000000000bb'
 const room={id,hotelId,name:'Phòng cũ',description:null,version:1,capacity:2,active:true,attributes:[],images:[],policy:{id,version:1,summary:'Hủy'}}
 const card={room,hotelName:'Cơ sở cũ',price:{totalVnd:1000000,nights:[{}]}},actions=[{type:'OPEN_ROOM',resourceId:id},{type:'REVIEW_QUOTE',resourceId:id}]
 const combo={hotelName:'Cơ sở cũ',roomCount:2,guests:4,totalVnd:1000000,matched:[],rooms:[{room,quantity:2,guests:4,totalVnd:1000000}]}
 const show=(extra:any,old=x.criteria)=>{
   const home=jest.fn(),quote=jest.fn()
   session.context={...x}
   store.dispatch(search.actions.edit(formOf(x.criteria)))
   request.mockImplementation(async(path:string,method?:string,body?:any)=>method==='PATCH'?{...session.context,revision:body.expectedRevision+1,criteria:body.criteria}:
     path.endsWith('/search')?{resultSetId:id,criteria:session.context!.criteria,contextRevision:session.context!.revision,items:[],nextCursor:null,expiresAt:new Date(Date.now()+300000).toISOString()}:
     page({...row,criteria:old,response:{...answer,resultSetId:'s',roomCards:[{...card,...extra}],actions}}))
   render(<Assistant online feedback={null} home={home} quote={quote} booking={jest.fn()}/>)
   return {home,quote}
 }
 test.each([['a combo',{combo}],['a room that is no longer free',{}]])('%s opens the hotel page',async(_name,extra)=>{
   const {home}=show(extra)
   fireEvent.press(await screen.findByText('Chi tiết'))
   await waitFor(()=>expect(home).toHaveBeenCalled())
   expect(store.getState().browse).toMatchObject({page:'hotel',roomId:id,hotelFirst:true,fromChat:true,card:{hotelName:'Cơ sở cũ',room:{hotelId}}})
 })
 test('a form that was changed but not searched does not stand in the way and comes back',async()=>{
   const {home}=show({combo}),draft={...formOf(x.criteria),guests:'9'}
   await screen.findByText('Chi tiết')
   act(()=>{store.dispatch(search.actions.edit(draft))})
   fireEvent.press(screen.getByText('Chi tiết'))
   await waitFor(()=>expect(home).toHaveBeenCalled())
   expect(store.getState().search.localDraft.guests).toBe(String(x.criteria.guests??''))
   screen.unmount();render(<Assistant online feedback={null} home={home} quote={jest.fn()} booking={jest.fn()}/>)
   await waitFor(()=>expect(store.getState().search.localDraft.guests).toBe('9'))
 })
 test('past dates open the hotel with the current ones and cannot be booked',async()=>{
   const {home}=show({}, {...x.criteria,checkIn:'2020-11-01',checkOut:'2020-11-02'})
   expect(await screen.findByText('Ngày ở của gợi ý này đã qua')).toBeTruthy()
   expect(screen.queryByText('Đặt phòng ngay')).toBeNull()
   fireEvent.press(screen.getByText('Chi tiết'))
   await waitFor(()=>expect(home).toHaveBeenCalled())
   expect(session.context?.criteria).toEqual(x.criteria);expect(store.getState().browse.page).toBe('hotel')
 })
})
test('U06-04 both cursors past 50, exact booking link, no duplicate rows',async()=>{
 session.user={id:'A',kind:'REGISTERED',email:null}
 request.mockImplementation(async(path:string)=>{
   if(path.startsWith('contexts/'))return page(null)
   const offset=Number(path.split('cursor=')[1]??0)
   return {items:Array.from({length:3},(_,i)=>path.startsWith('stays')?
     {id:'s'+(offset+i),label:'Kỳ mẫu '+(offset+i),criteria:x.criteria,candidateRoomIds:['r']}:
     {id:'b'+(offset+i),criteria:x.criteria,status:'CONFIRMED',stayId:'s'+(offset+i)}),
     nextCursor:offset<48?String(offset+3):null}
 })
 mount()
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
 fireEvent.press(screen.getByLabelText('Đổi ngữ cảnh'))
 await screen.findByText('Đặt phòng #b0')
 for(const [prefix,index] of [['s',0],['b',0]] as const){
   for(let i=3;i<=48;i+=3){
     await act(async()=>{fireEvent.press(screen.getAllByText('Xem thêm')[index])})
     expect(screen.getByText((prefix==='s'?'Kỳ mẫu ':'Đặt phòng #b')+i)).toBeTruthy()
   }
 }
 expect(screen.getAllByRole('radio')).toHaveLength(103)
 expect(screen.getByText(/Kỳ mẫu 50 · #b50/)).toBeTruthy()
 expect(screen.queryByText('Xem thêm')).toBeNull()
},40000)
test('U06-01 copy exact text only, fail closed and no mutation',async()=>{
 const native=require('react-native').NativeModules
 const old=native.Clipboard
 const value='Ngân sách 1 triệu. Sao chép'
 const setString=jest.fn(),getString=jest.fn().mockResolvedValueOnce(value).mockRejectedValueOnce(Error())
 native.Clipboard={setString,getString}
 try{
   request.mockResolvedValue(page({...row,userText:value}))
   mount()
   await screen.findByText(value)
   await act(async()=>{fireEvent.press(screen.getAllByLabelText('Sao chép')[0])})
   expect(setString).toHaveBeenCalledWith(value)
   expect(screen.getByText('Đã sao chép')).toBeTruthy()
   await act(async()=>{fireEvent.press(screen.getAllByLabelText('Sao chép')[1])})
   expect(screen.getByText('Không thể sao chép')).toBeTruthy()
   session.generation++
   fireEvent.press(screen.getAllByLabelText('Sao chép')[0])
   expect(setString).toHaveBeenCalledTimes(2)
   expect(request).toHaveBeenCalledTimes(1)
 }finally{native.Clipboard=old}
})

test.each([true,false])('B01/B02 expired context reconciles original POST first, receipt %s',async known=>{
 const port=session.port as any,save=session.savePrivate
 const input={contextId:x.id,turnId:row.id,text:row.userText}
 let raw:string|null=JSON.stringify(input)
 port.load=async()=>raw
 session.savePrivate=jest.fn(async(_u,_g,_k,value)=>{raw=value})
 session.context={...x,expiresAt:new Date(Date.now()-10000).toISOString()}
 request.mockImplementation(async path=>{
   if(known&&path==='assistant/turns/turn')return row
   throw Error('NOT_FOUND')
 })
 try{
   mount()
   await screen.findByText('Ngữ cảnh đã hết hạn')
   await waitFor(()=>expect(request.mock.calls[0][0]).toBe('assistant/turns/turn'))
   if(known)expect(await screen.findByText(answer.summary)).toBeTruthy()
   else{
     expect(raw).toBe(JSON.stringify(input))
     fireEvent.press(await screen.findByText('Bỏ yêu cầu và giữ bản nháp'))
     await waitFor(()=>expect(session.assistantDraft).toBe(input.text))
   }
   expect(raw).toBeNull()
   expect(request.mock.calls.every(([,method])=>!method||method==='GET')).toBe(true)
 }finally{delete port.load;session.savePrivate=save}
})

for(const scenario of ['ACK','LOST','TIMEOUT','CANCEL','NOOP','SUPERSEDED']){
 test('C03 C05 C07 C08 D08 E03 slots '+scenario,async()=>{
   const budget=3000000, initial={...x.criteria,budgetTotalVnd:scenario==='NOOP'?budget:2000000}
   session.context={...x,criteria:initial}
   store.dispatch(search.actions.edit(formOf(initial)))
   const revision=scenario==='NOOP'?1:2
   const displayV1={resume:true,criteria:initial,slots:{amount:1500000,guests:4,until:new Date(Date.now()+150000).toISOString()}}
   if(scenario==='NOOP')displayV1.slots.guests=initial.guests!
   const question={...clarification(),displayV1}
   const ready={...x,revision,criteria:{...initial,guests:displayV1.slots.guests,budgetTotalVnd:budget}}
   let writes=0,reads=0
   request.mockImplementation(async(path:string,method:string,body:any)=>{
     if(method==='PATCH'){
       writes++
       if(scenario==='LOST')throw Error('network')
       return ready
     }
     if(path==='assistant/turns/turn')return {...question,displayV1:{...displayV1,ackRevision:revision,criteria:ready.criteria}}
     if(path==='contexts/X')return ready
     if(path.endsWith('/search')){
       reads++
       if(scenario==='TIMEOUT')throw Error('network')
       return {resultSetId:'431cf08d-b014-4c5f-a51f-e65f739da153',contextRevision:revision,expiresAt:new Date(Date.now()+30000).toISOString(),items:[],nextCursor:null}
     }
     return page(scenario==='SUPERSEDED'&&path.includes('limit=1')?{...question,id:'different'}:question)
   })
   mount()
   fireEvent.press(await screen.findByText('Chọn cách tính ngân sách'))
   fireEvent.press(await screen.findByText('Mỗi đêm'))
   await screen.findByText(/1.500.000.*trung bình/)
   expect(writes).toBe(0)
   if(scenario==='CANCEL'){fireEvent.press(screen.getByText('Quay lại'));expect(writes).toBe(0);return}
   const submit=screen.getByText('Xác nhận và tiếp tục')
   await act(async()=>{fireEvent.press(submit);fireEvent.press(submit)})
   if(scenario==='SUPERSEDED'){expect(writes).toBe(0);expect(reads).toBe(0);return}
   await waitFor(()=>expect(reads).toBe(1))
   expect(writes).toBe(1)
   const patch=request.mock.calls.find(c=>c[1]==='PATCH')![2]
   expect(patch.criteria).toEqual(ready.criteria)
   expect(patch.budgetUnit).toBe('NIGHT')
   expect(patch.continuationTurnId).toBe(row.id)
   expect(session.context?.revision).toBe(revision)
   expect(screen.getByText(scenario==='NOOP'?/Đã xác nhận, giữ nguyên/:/Đã cập nhật nhu cầu/)).toBeTruthy()
   if(scenario==='TIMEOUT')expect(screen.getByText(/chưa nhận được kết quả mới/)).toBeTruthy()
   else expect(screen.getByText(/Chưa có phòng phù hợp/)).toBeTruthy()
 })
}
test('D01 D02 D03 D06 U02 server snapshot survives remount without quote or technical clipboard metadata',async()=>{
 const native=require('react-native').NativeModules,previous=native.Clipboard
 const setString=jest.fn()
 native.Clipboard={setString,getString:async()=>setString.mock.calls[0][0]}
 try{
   const past={...clarification(),displayV1:{resume:true,criteria:{...x.criteria,guests:4},ackRevision:2,
     result:{expiresAt:new Date(Date.now()+60000).toISOString(),resultSetId:'private-key',items:[
      {room:{name:'Phòng Gỗ',id:'secret-id',attributes:[],images:[]},hotelName:'Mẫu',price:{totalVnd:1800000}}]}}}
   request.mockResolvedValue({items:[{...row,id:'new',contextRevision:3},past],nextCursor:null})
   session.context={...x,revision:3}
   const view=mount()
   await screen.findByText('Phòng Gỗ')
   view.unmount();session.privateCache.clear()
   mount()
   await screen.findByText('Phòng Gỗ')
   // An earlier hotel stays open to the guest. Price and rooms are read again on the way in.
 expect(screen.getByText('Đặt phòng ngay')).toBeTruthy()
   await act(async()=>fireEvent.press(screen.getAllByLabelText('Sao chép')[1]))
   const value=setString.mock.calls[0][0]
   for(const fact of ['4 khách','Phòng Gỗ','1.800.000','tiêu chí cũ','Chưa giữ phòng'])expect(value).toContain(fact)
   expect(value).not.toMatch(/private-key|secret-id|Sao chép|báo giá/)
 }finally{native.Clipboard=previous}
})
test('D05 older cursor keeps all 23 distinct messages',async()=>{
 const items=Array.from({length:23},(_,i)=>({...row,id:'turn'+i,userText:'synthetic-'+i}))
 request.mockImplementation(async p=>p.endsWith('cursor=older')?{items:items.slice(20),nextCursor:null}:{items:items.slice(0,20),nextCursor:'older'})
 mount()
 fireEvent.press(await screen.findByText('Xem tin trước'))
 await screen.findByText('synthetic-22')
 for(const x of items)expect(screen.getAllByText(x.userText)).toHaveLength(1)
 expect(screen.queryByText('Xem tin trước')).toBeNull()
})
test('D04 old snapshot past result TTL on current revision',async()=>{
 const past={...clarification(),displayV1:{resume:true,criteria:x.criteria,ackRevision:x.revision,
   result:{expiresAt:new Date(Date.now()-1000).toISOString(),resultSetId:'expired',items:[
    {room:{name:'Phòng Gỗ',id:'hidden',attributes:[],images:[]},hotelName:'Mẫu',price:{totalVnd:1800000}}]}}}
 request.mockResolvedValue(page(past))
 mount()
 await screen.findByText('Phòng Gỗ')
 for(const text of ['Kết quả đã cũ','Kết quả đã cũ · Tìm lại'])expect(screen.getByText(text)).toBeTruthy()
 // An earlier hotel stays open to the guest. Price and rooms are read again on the way in.
 expect(screen.getByText('Đặt phòng ngay')).toBeTruthy()
 expect(screen.queryByText('Ngữ cảnh đã hết hạn')).toBeNull()
})

test.each(['NOT_FOUND','network','revision'])('B03 distinguish %s from expiration',async kind=>{
 session.context={...x,expiresAt:new Date(Date.now()+600000).toISOString()}
 request.mockImplementation(async path=>{
  if(path==='contexts/X'){
   if(kind==='revision')return {...session.context,revision:2}
   throw Error(kind)
  }
  return page(null)
 })
 mount()
 await waitFor(()=>expect(request).toHaveBeenCalled())
 if(kind==='NOT_FOUND')await screen.findByText('Ngữ cảnh không còn khả dụng')
 if(kind==='revision')await screen.findByText('Bản trên máy chủ')
 if(kind==='network')await screen.findByText(/Chưa thể hoàn tất/)
 expect(screen.queryByText('Ngữ cảnh đã hết hạn')).toBeNull()
 expect(session.context?.revision).toBe(1)
})
test.each([false,true])('B06 restart double tap while generation changes %s',async change=>{
 session.context={...x,expiresAt:new Date(Date.now()-1000).toISOString()}
 let finish!:(v:unknown)=>void
 request.mockImplementation(async path=>path==='contexts'?new Promise(r=>finish=r):page(null))
 mount()
 const start=await screen.findByText('Bắt đầu lại')
 await waitFor(()=>expect(request).toHaveBeenCalledTimes(1))
 await act(async()=>{fireEvent.press(start);fireEvent.press(start)})
 expect(request.mock.calls.filter(c=>c[0]==='contexts')).toHaveLength(1)
 if(change){session.generation++;session.context={...x,id:'OTHER'};session.assistantDraft='other'}
 await act(async()=>finish({...x,id:'NEW'}))
 expect(session.context?.id).toBe(change?'OTHER':'NEW')
 if(change)expect(session.assistantDraft).toBe('other')
 expect(request.mock.calls.some(v=>v[0]==='assistant/turns')).toBe(false)
})
test('B04 processing and expiry, abandon then late old result cannot replace fresh draft',async()=>{
 const port=session.port as any,save=session.savePrivate
 let raw=JSON.stringify({contextId:x.id,turnId:row.id,text:row.userText})
 port.load=async()=>raw
 session.savePrivate=jest.fn(async(_u,_g,_k,value)=>{raw=value})
 session.context={...x,expiresAt:new Date(Date.now()-1000).toISOString()}
 const app=require('react-native').AppState,prior=app.currentState
 app.currentState='active'
 let late!: (value:unknown)=>void
 let lookups=0
 request.mockImplementation(async path=>{
  if(path==='contexts')return {...x,id:'NEW'}
  if(path==='assistant/turns/turn')return ++lookups>1?new Promise(r=>late=r):{...row,state:'PROCESSING',response:null}
  return page(null)
 })
 try{
  mount()
  const keep=await screen.findByText('Bỏ yêu cầu và giữ bản nháp')
  await waitFor(()=>expect(late).toBeDefined(),{timeout:4000})
  await act(async()=>fireEvent.press(keep))
  await waitFor(()=>expect(raw).toBeNull())
  await act(async()=>fireEvent.press(screen.getByText('Bắt đầu lại')))
  await waitFor(()=>expect(session.context?.id).toBe('NEW'))
  raw=JSON.stringify({contextId:'NEW',turnId:'newturn',text:'fresh'})
  fireEvent.changeText(screen.getByLabelText('Nhập yêu cầu'),'fresh')
  await act(async()=>late(row))
  expect(session.assistantDraft).toBe('fresh')
  expect(raw).toContain('newturn')
  expect(screen.queryByText(answer.summary)).toBeNull()
  expect(request.mock.calls.filter(c=>c[0]==='assistant/turns/turn')).toHaveLength(2)
  expect(request.mock.calls.some(c=>c[0]==='assistant/turns')).toBe(false)
 }finally{app.currentState=prior;delete port.load;session.savePrivate=save}
})

test.each([
 ['Đừng tìm phòng cho 4 khách','Mình chưa thay đổi hay tìm thêm phòng.'],
 ['Tìm phòng ở Hội An','Hiện mình chỉ hỗ trợ Đà Lạt. Bạn muốn tìm ở Đà Lạt không?'],
 ['Âm 1 triệu','Ngân sách cần lớn hơn 0 đồng. Bạn kiểm tra lại nhé.'],
])('Q03 Q04 Q05 no implicit consent or stale actions on %s',async(userText,summary)=>{
 request.mockResolvedValue(page({...row,userText,createdAt:new Date().toISOString(),
   response:{...answer,status:'NEEDS_INPUT',summary}}))
 mount()
 expect(await screen.findByText(summary)).toBeTruthy()
 expect(screen.queryByText('Kiểm tra nhu cầu')).toBeNull()
 expect(screen.queryByText('Xác nhận và tiếp tục')).toBeNull()
 expect(screen.queryByText('Đặt phòng ngay')).toBeNull()
 expect(request).toHaveBeenCalledTimes(1)
 expect(session.context).toBe(x)
})

test('D02 two consecutive confirmations keep the first receipt and result without a history reload',async()=>{
 const first={...x,criteria:{...x.criteria,budgetTotalVnd:3000000}}
 session.context=first
 store.dispatch(search.actions.edit(formOf(first.criteria)))
 const makeQuestion=(id:string,amount:number)=>({...clarification(),id,contextRevision:1,
   userText:'Ngân sách '+amount,displayV1:{resume:true,criteria:first.criteria,
    slots:{amount,guests:2,until:new Date(Date.now()+120000).toISOString()}}})
 let latest=makeQuestion('turn',1500000)
 let writes=0,reads=0
 request.mockImplementation(async(path:string,method:string,body:any)=>{
   if(path==='assistant/turns'&&method==='POST'){
     latest=makeQuestion(body.turnId,500000)
     return latest
   }
   if(method==='PATCH'){
     writes++
     return {...first,criteria:body.criteria,revision:writes}
   }
   if(path.endsWith('/search')){
     reads++
     return {resultSetId:'431cf08d-b014-4c5f-a51f-e65f739da153',contextRevision:reads,
       expiresAt:new Date(Date.now()+30000).toISOString(),items:reads===1?[
        {room:{name:'Phòng cũ',id:'431cf08d-b014-4c5f-a51f-e65f739da155',hotelId:first.criteria.locationId,description:null,
           version:1,capacity:2,active:true,policy:{id:first.criteria.locationId,version:1,summary:'Điều kiện'},attributes:[],images:[]},
         hotelName:'Mẫu',matched:[],unmatched:[],unknown:[],availabilityCheckedAt:new Date().toISOString(),
         price:{totalVnd:1800000,currency:'VND',includesTaxAndFees:'YES',nights:[
           {date:first.criteria.checkIn,totalVnd:900000},{date:'2090-12-21',totalVnd:900000}]}}
       ]:[],nextCursor:null}
   }
   return page(latest)
 })
 mount()
 const approve=async()=>{
   fireEvent.press(await screen.findByText('Chọn cách tính ngân sách'))
   fireEvent.press(await screen.findByText('Mỗi đêm'))
   fireEvent.press(await screen.findByText('Xác nhận và tiếp tục'))
 }
 await approve()
 await screen.findByText('Phòng cũ')
 fireEvent.changeText(screen.getByLabelText('Nhập yêu cầu'),'Ngân sách 500k')
 fireEvent.press(screen.getByLabelText('Gửi'))
 await screen.findByText('Ngân sách 500000')
 await approve()
 await screen.findByText(/Chưa có phòng phù hợp/)
 expect(writes).toBe(2)
 expect(reads).toBe(2)
 expect(screen.getByText('Phòng cũ')).toBeTruthy()
 expect(screen.getByText('Phản hồi theo tiêu chí cũ')).toBeTruthy()
 // An earlier hotel stays open to the guest. Price and rooms are read again on the way in.
 expect(screen.getByText('Đặt phòng ngay')).toBeTruthy()
})

test.each(['clarify','review','explicit'])('112-T01 poll sort %s enforces confirmation boundary',async mode=>{
 const app=require('react-native').AppState,previous=app.currentState
 app.currentState='active'
 const criteria={...x.criteria,sort:'PRICE_ASC'}
 const patch=mode==='clarify'?null:{proposalId:'p',baseRevision:1,requiresConfirmation:mode==='review',criteria}
 const pending={...row,state:'PROCESSING',stage:'PLANNING',response:null}
 const result={...row,response:{...answer,proposedPatch:patch}}
 const next={...x,criteria,revision:2}
 request.mockResolvedValueOnce(page(pending)).mockResolvedValueOnce(result).mockResolvedValueOnce(next)
 try{
   mount()
   await screen.findByText('Dừng')
   const writes=()=>request.mock.calls.filter(c=>c[1]==='PATCH')
   await waitFor(()=>expect(request.mock.calls.some(c=>c[0]==='assistant/turns/turn')).toBe(true),{timeout:3500})
   if(mode!=='explicit'){
     expect(writes()).toHaveLength(0)
     expect(session.context).toBe(x)
     if(mode==='clarify'){expect(screen.queryByText('Áp dụng thay đổi')).toBeNull();return}
     fireEvent.press(await screen.findByText('Áp dụng thay đổi'))
   }
   await waitFor(()=>expect(session.context).toEqual(next))
   expect(writes()).toHaveLength(1)
 }finally{app.currentState=previous}
})
test('every wish the guest named is marked on the card, apart from the other facts',async()=>{
 const id='00000000-0000-4000-8000-0000000000aa',wide=jest.spyOn(require('react-native'),'useWindowDimensions').mockReturnValue({width:400,height:800,fontScale:1,scale:2})
 const room={id,hotelId:id,name:'Deluxe',description:null,version:1,capacity:2,active:true,attributes:[],images:[],policy:{id,version:1,summary:'Hủy'}}
 request.mockResolvedValue(page({...row,createdAt:new Date().toISOString(),response:{...answer,roomCards:[{room,hotelName:'Khách sạn A',price:{totalVnd:1000000,nights:[{}]}}],
   fit:[{roomId:id,reasons:['Khách sạn 4 sao','Có bể bơi','Có bàn làm việc'],misses:[],highlights:['Phòng gym','Quầy bar'],stars:4,cover:null}]}}))
 mount()
 const weight=(text:string)=>(require('react-native').StyleSheet.flatten(screen.getByText(text).props.style) as any).fontWeight
 await screen.findByText('Có bàn làm việc')
 for(const text of ['Khách sạn 4 sao','Có bể bơi','Có bàn làm việc'])expect(weight(text)).toBe('700')
 expect(weight('Phòng gym')).toBeUndefined();expect(screen.queryByText('Quầy bar')).toBeNull()
 wide.mockRestore()
})
describe('trip and paid hotel',()=>{
 const card=(id:string,name:string)=>({room:{id,name,attributes:[],images:[]},hotelName:'Khách sạn '+name,price:{totalVnd:2830000}})
 const item=(name:string,extra={})=>({kind:'ATTRACTION',start:'09:00',end:'10:00',travelMinutes:10,distanceKm:2,reasons:['INTEREST'],notes:[],
   place:{id:name,name,address:'Đà Lạt',latitude:11.9,longitude:108.4,priceMinVnd:0,priceMaxVnd:0,images:[]},...extra})
 const room=(id:string,name:string)=>({id,name,attributes:[],images:[]})
 const trip={note:'Đi thong thả nhé.',choosing:false,alternatives:[
   {priceDiffVnd:-330000,distanceKm:1.2,card:{...card('C','C'),price:{totalVnd:2500000,nights:[{}],flashSale:{id:'F',percentOff:20,endsAt:'',originalTotalVnd:3125000,nights:[{}]}}}},
   {priceDiffVnd:170000,distanceKm:null,card:{...card('D','D'),price:{totalVnd:3000000,nights:[{}]},combo:{hotelName:'Khách sạn D',roomCount:2,guests:4,totalVnd:3000000,matched:[],rooms:[{room:room('D','Phòng đôi'),quantity:2,guests:4,totalVnd:3000000}]}}}],plan:{lodging:{hotelName:'Khách sạn A'},weather:{source:'FIXTURE'},warnings:['BUDGET_TIGHT'],
   costs:{lodgingVnd:2830000,extraMinVnd:100000,extraMaxVnd:300000,unknownPrices:1,budgetTotalVnd:5000000},
   days:[{date:'2090-12-20',rainProbabilityPct:40,items:[item('Dinh I'),item('Thác Prenn',{notes:['PRICE_UNKNOWN'],reasons:[]})]}]}}
 const planned=(change={})=>({...row,createdAt:new Date().toISOString(),userText:'Lên lịch trình',response:{...answer,trip,resultSetId:'S',roomCards:[card('R','Phòng A')],
   actions:[{type:'OPEN_ROOM',resourceId:'R'},{type:'REVIEW_QUOTE',resourceId:'R'}],sponsored:[{campaignId:'C',card:card('Q','Phòng B')}],...change}})
 const posts=()=>request.mock.calls.filter(([path,method])=>method==='POST'&&path==='assistant/turns').map(([,,body])=>body.text)
 const reply=(item:unknown)=>async(path:string,method?:string,body?:any)=>path==='assistant/turns'&&method==='POST'?
   {...row,id:body.turnId,contextId:'X',userText:body.text,state:'PROCESSING',stage:'RECEIVED',response:null}:path.includes('/turns')?page(item):{ok:true}
 test('shows suggestions apart from the bookable hotel and labels the paid one',async()=>{
  request.mockImplementation(reply(planned()))
  mount()
  expect(await screen.findByText('Dinh I')).toBeTruthy()
  for(const text of ['Đi thong thả nhé.','Được tài trợ','Chưa rõ giá','Ngân sách hơi sát nếu chi ở mức cao.'])expect(screen.getByText(text)).toBeTruthy()
  expect(screen.getByText(/chỉ là gợi ý/)).toBeTruthy()
  // The hotel of the plan stands apart with its own button. One paid hotel follows. No place can be booked.
  expect(screen.getByText('Khách sạn cho lịch trình này')).toBeTruthy();expect(screen.getAllByText('Đặt ngay')).toHaveLength(1)
  expect(screen.getAllByText('Đặt phòng ngay')).toHaveLength(1)
  // The offered hotels come with the plan. The guest picks one of them.
  expect(screen.queryByText('Khách sạn C')).toBeNull()
  await act(async()=>fireEvent.press(screen.getByText('Đổi khách sạn')))
  for(const text of ['Khách sạn C','Rẻ hơn 330.000 ₫ · cách khách sạn cũ khoảng 1,2 km','2 × Phòng đôi','Flash Sale −20%'])expect(screen.getByText(text.replace(' ₫','\u00a0₫'))).toBeTruthy()
  await act(async()=>fireEvent.press(screen.getByLabelText('Chọn Khách sạn C')))
  expect(posts()).toEqual(['Chọn Khách sạn C cho lịch trình'])
 })
 test('one tap asks to drop a place',async()=>{
  request.mockImplementation(reply(planned()))
  mount()
  await screen.findByText('Dinh I')
  await act(async()=>fireEvent.press(screen.getByLabelText('Đổi Dinh I')))
  expect(posts()).toEqual(['Bỏ Dinh I khỏi lịch trình'])
 })
 test('a tap on the paid hotel is counted and opens the normal review',async()=>{
  request.mockImplementation(reply(planned()))
  mount()
  await screen.findByText('Được tài trợ')
  await act(async()=>fireEvent.press(screen.getAllByText('Đặt phòng ngay')[0]))
  expect(request).toHaveBeenCalledWith('assistant/turns/turn/sponsored-click','POST',{campaignId:'C'})
  expect(request.mock.calls.some(([path])=>path==='bookings'||path==='quotes')).toBe(false)
 })
 test('the hotel of a plan is labelled when it pays and still shows once',async()=>{
  request.mockImplementation(reply(planned({sponsored:[{campaignId:'P',card:card('R','Phòng A')},{campaignId:'C',card:card('Q','Phòng B')}]})))
  mount()
  await screen.findByText('Dinh I')
  expect(screen.getAllByText('Được tài trợ')).toHaveLength(2);expect(screen.getAllByText('Đặt phòng ngay')).toHaveLength(1)
  await act(async()=>fireEvent.press(screen.getByText('Đặt ngay')))
  expect(request).toHaveBeenCalledWith('assistant/turns/turn/sponsored-click','POST',{campaignId:'P'})
 })
 test('the steps show one at a time and a quick answer waits until they can be read',async()=>{
  const {useThinking,Thinking}=require('../src/features/assistant/components/Thinking'),{Text}=require('react-native')
  const Probe=({turn}:{turn:any})=>{const {thinking,at}=useThinking(turn);return thinking?<Thinking at={at}/>:<Text>Xong</Text>}
  jest.useFakeTimers()
  try{
   const view=render(<Probe turn={{...row,state:'PROCESSING',stage:'RECEIVED'}}/>)
   expect(screen.getByText('Đã nhận yêu cầu')).toBeTruthy()
   view.rerender(<Probe turn={{...row,state:'PROCESSING',stage:'RETRIEVING'}}/>)
   expect(screen.queryByText('Đang tra cứu')).toBeNull()
   view.rerender(<Probe turn={{...row,state:'COMPLETED',stage:'DONE'}}/>)
   for(let i=0;i<2;i++)act(()=>{jest.advanceTimersByTime(460)})
   expect(screen.getByText('Đang tra cứu')).toBeTruthy();expect(screen.queryByText('Xong')).toBeNull()
   act(()=>{jest.advanceTimersByTime(500)});expect(screen.getByText('Xong')).toBeTruthy()
   view.unmount()
   render(<Probe turn={{...row,state:'COMPLETED',stage:'DONE'}}/>);expect(screen.getByText('Xong')).toBeTruthy()
  }finally{jest.useRealTimers()}
 })
 test('paid hotels come first with a label, each hotel shows once, and each tap names its own campaign',async()=>{
  const size=jest.spyOn(require('react-native'),'useWindowDimensions').mockReturnValue({width:390,height:844,scale:3,fontScale:1})
  const paid=(id:string,name:string)=>({campaignId:'C'+id,card:card(id,name),fit:{roomId:id,reasons:['Lý do '+name],misses:[],stars:5,cover:null}})
  const actions=['R','T'].flatMap(resourceId=>[{type:'OPEN_ROOM',resourceId},{type:'REVIEW_QUOTE',resourceId}])
  // B is a normal result too, with another room.
  request.mockImplementation(reply(planned({trip:undefined,roomCards:[card('R','A'),card('T','B')],actions,fit:[],sponsored:[paid('P','B'),paid('Q','D')]})))
  mount()
  expect(await screen.findByText('Lý do B')).toBeTruthy()
  expect(screen.getAllByText('Được tài trợ')).toHaveLength(2)
  expect(screen.getAllByLabelText(/^Đặt ngay /).map(x=>x.props.accessibilityLabel)).toEqual(['B','D','A'].map(x=>'Đặt ngay Khách sạn '+x))
  await act(async()=>fireEvent.press(screen.getByLabelText('Chi tiết Khách sạn D')))
  expect(request).toHaveBeenCalledWith('assistant/turns/turn/sponsored-click','POST',{campaignId:'CQ'})
  size.mockRestore()
 })
 test('several hotels stand side by side with their own class, facility and buttons',async()=>{
  const both=[card('R','A'),card('T','B')],actions=['R','T'].flatMap(resourceId=>[{type:'OPEN_ROOM',resourceId},{type:'REVIEW_QUOTE',resourceId}])
  const cover={id:'00000000-0000-4000-8000-000000000001',version:1,alt:'Khách sạn A · Ảnh 1'}
  const size=jest.spyOn(require('react-native'),'useWindowDimensions').mockReturnValue({width:390,height:844,scale:3,fontScale:1})
  request.mockImplementation(reply(planned({trip:undefined,sponsored:undefined,roomCards:both,actions,fit:[{roomId:'R',reasons:['Có bể bơi trong nhà'],misses:[],highlights:['Giáp biển','Spa','Phòng gym','Quầy bar'],stars:4,cover},{roomId:'T',reasons:['Có bể bơi ngoài trời'],misses:[],stars:null,cover:null}]})))
  mount()
  expect(await screen.findByText('Có bể bơi trong nhà')).toBeTruthy()
  // Four lines at most, so the last one gives way to what the guest asked for.
  for(const text of ['Giáp biển','Spa','Phòng gym'])expect(screen.getByText(text)).toBeTruthy()
  expect(screen.queryByText('Quầy bar')).toBeNull()
  expect(screen.getByLabelText('Khách sạn 4 sao')).toBeTruthy();expect(screen.getByLabelText('Khách sạn A · Ảnh 1')).toBeTruthy()
  expect(screen.queryAllByLabelText(/^Khách sạn \d sao$/)).toHaveLength(1)
  for(const name of ['A','B'])for(const what of ['Chi tiết','Đặt ngay'])expect(screen.getByLabelText(what+' Khách sạn '+name)).toBeTruthy()
  size.mockRestore()
 })
 test('each room says why it fits and what it does not meet, and a search confirmation names the search',async()=>{
  const found=planned({trip:undefined,sponsored:undefined,fit:[{roomId:'R',reasons:['Cách Hồ Xuân Hương khoảng 0,8 km'],misses:['Chưa xác nhận có bàn làm việc']}]})
  request.mockImplementation(reply({...found,userText:'Phòng nào có bàn làm việc?'}))
  const view=mount()
  expect(await screen.findByText('Cách Hồ Xuân Hương khoảng 0,8 km')).toBeTruthy()
  expect(screen.getByText('Chưa xác nhận có bàn làm việc')).toBeTruthy()
  expect(screen.getByText('Đặt phòng ngay')).toBeTruthy()
  view?.unmount()
  request.mockImplementation(reply({...row,createdAt:new Date().toISOString(),userText:'Khách sạn nào ở Đà Nẵng?',response:{...answer,actions:[{type:'ASK_ASSISTANT',resourceId:'turn',label:'Tìm phòng'}],
    proposedPatch:{proposalId:'P',baseRevision:1,criteria:{...x.criteria,guests:3},requiresConfirmation:true,expiresAt:new Date(Date.now()+200000).toISOString()}}}))
  mount()
  expect(await screen.findByText('Xác nhận và tìm phòng')).toBeTruthy()
 })
 test('an old plan keeps the itinerary, hides booking and paid cards, and can refresh',async()=>{
  request.mockImplementation(reply({...planned(),createdAt:new Date(Date.now()-400000).toISOString()}))
  mount()
  await screen.findByText('Dinh I')
  expect(screen.queryByText('Đặt phòng ngay')).toBeNull()
  expect(screen.queryByText('Được tài trợ')).toBeNull()
  await act(async()=>fireEvent.press(screen.getByText('Cập nhật lịch và giá')))
  expect(posts()).toEqual(['Lên lịch trình'])
 })
 test('confirmed dates send the same request again without a search',async()=>{
  const criteria={...x.criteria,guests:3},text='Lên lịch trình cho 3 người'
  const asked={...row,createdAt:new Date().toISOString(),userText:text,response:{...answer,actions:[{type:'ASK_ASSISTANT',resourceId:'turn'}],
    proposedPatch:{proposalId:'P',baseRevision:1,criteria,requiresConfirmation:true,expiresAt:new Date(Date.now()+200000).toISOString()}}}
  const base=reply(asked)
  request.mockImplementation(async(path,method,body)=>method==='PATCH'?{...x,revision:2,criteria}:base(path,method,body))
  mount()
  const confirm=await screen.findByText('Xác nhận và tạo lịch trình')
  await act(async()=>fireEvent.press(confirm))
  expect(posts()).toEqual([text])
  expect(request.mock.calls.find(([path,method])=>path==='assistant/turns'&&method==='POST')![2].contextRevision).toBe(2)
  expect(request.mock.calls.some(([path])=>path.endsWith('/search'))).toBe(false)
 })
})
