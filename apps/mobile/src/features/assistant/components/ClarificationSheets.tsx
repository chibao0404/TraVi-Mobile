import {Text} from 'react-native'
import {vnd} from '../../../core/i18n/vi'
import {session} from '../../../core/session/native'
import {store} from '../../../data/store'
import {formOf,validateDraft} from '../../../domain/criteria'
import {Sheet} from '../../../shared/search-form/Sheet'
import {Action} from '../../../shared/ui/Action'
import {Decision} from '../../../shared/ui/Decision'
import {s} from '../../../shared/ui/styles'
import {styles} from '../assistant.styles'
import {meta} from '../criteria-text'
import type {AssistantModel} from '../hooks/useAssistant'
import {sync} from '../sync-context'

export function ClarificationSheets({chat}:{chat:AssistantModel}){
 const {bind,blocked,complete,ctx,current,intent,open,pending,resolvedDates,reviewSlots,run,saveDates,say,setContext,
   sheet}=chat
 return <>
  {sheet==='unit'&&intent&&resolvedDates&&<Decision title="Tính ngân sách thế nào?" close={()=>open('')}>
    <Text style={styles.body}>{meta(resolvedDates)} · {vnd(intent.row.displayV1!.slots!.amount!)}</Text>
    <Action outline title="Mỗi đêm" onPress={()=>reviewSlots(intent.row,resolvedDates,'NIGHT')}/>
    <Action outline title="Toàn kỳ" onPress={()=>reviewSlots(intent.row,resolvedDates,'TOTAL')}/>
  </Decision>}
  {sheet==='review'&&intent&&resolvedDates&&<Decision title="Xác nhận nhu cầu" close={()=>open('')}>
    <Text style={styles.body}>{meta(resolvedDates)}</Text>
    <Text style={s.note}>{intent.unit==='NIGHT'?vnd(intent.row.displayV1!.slots!.amount!)+' trung bình mỗi đêm × ':''}
      {(Date.parse(resolvedDates.checkOut!)-Date.parse(resolvedDates.checkIn!))/86400000} đêm · {resolvedDates.budgetTotalVnd?vnd(resolvedDates.budgetTotalVnd)+' toàn kỳ':'Chưa giới hạn ngân sách'}</Text>
    {!!intent.row.displayV1?.slots?.preferences?.length&&<Text style={s.note}>Ưu tiên {intent.row.displayV1.slots.preferences.map(a=>a==='wifi'?'Wi-Fi':'bàn làm việc').join(', ')}</Text>}
    <Action solid title={intent.resume?"Xác nhận và tiếp tục":"Xác nhận thay đổi"} disabled={pending} onPress={()=>{open('');void run(n=>complete(n,resolvedDates,intent))}}/>
  </Decision>}
  {sheet==='amount'&&intent&&<Decision title="Xác nhận ngân sách" close={()=>open('')}>
    <Text style={styles.body}>{meta(resolvedDates??intent.base.criteria)}</Text>
    {intent.unit==='Mỗi đêm'&&<Text style={s.note}>Mức trung bình mỗi đêm × {(Date.parse((resolvedDates??intent.base.criteria).checkOut!)-Date.parse((resolvedDates??intent.base.criteria).checkIn!))/86400000} đêm. Giá từng đêm có thể khác nhau.</Text>}
    <Text style={s.label}>{intent.base.criteria.budgetTotalVnd?vnd(intent.base.criteria.budgetTotalVnd):'Chưa giới hạn'} → {vnd(intent.amount!)} toàn kỳ</Text>
    <Action solid title={intent.resume?'Xác nhận và tiếp tục':'Xác nhận ngân sách'} onPress={()=>{
      const next={...(resolvedDates??intent.base.criteria),budgetTotalVnd:intent.amount!}
      if(intent.resume&&!next.guests){saveDates(next);bind({...intent,amount:undefined,nightly:undefined});open('people');return}
      open('');void run(n=>complete(n,next,intent))
    }}/>
  </Decision>}
  {(sheet==='dates'||sheet==='people'||sheet==='location')&&<Sheet kind={sheet} continueSearch={!!intent?.resume&&!intent.row.displayV1?.slots} value={intent&&resolvedDates?formOf(resolvedDates):store.getState().search.localDraft} close={()=>{bind(undefined);open('')}}
   apply={form=>{open('');void run(async n=>{
     const next=validateDraft(form).criteria
     if(!next||ctx?.scope.bookingId||ctx?.scope.stayId||blocked)throw Error('fields')
     if(intent){
       if(intent.row.displayV1?.slots){reviewSlots(intent.row,next);return}
       if(intent.nightly){
         const nights=(Date.parse(next.checkOut!)-Date.parse(next.checkIn!))/86400000
         const amount=nights*intent.nightly
         if(!Number.isSafeInteger(amount)||amount<=0||amount>2147483647)throw Error('amount')
         saveDates(next);bind({...intent,amount,unit:'Mỗi đêm'});open('amount');return
       }
       if(intent.amount&&sheet==='dates'){saveDates(next);open('amount');return}
       if(intent.resume&&!next.guests){
         if(sheet==='people'){say('Hãy chọn số khách để tiếp tục.');return}
         saveDates(next);open('people');return
       }
       if(intent.resume&&(!next.checkIn||!next.checkOut)){saveDates(next);open('dates');return}
       await complete(n,next,intent);return
     }
     await session.sync(next)
     if(!current(n)||!session.context)return
     sync(session.context);setContext(session.context);say('Đã xác nhận nhu cầu. Bạn có thể tiếp tục hỏi.')
   })}}/>}
 </>
}
