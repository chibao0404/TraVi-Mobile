import {ScrollView,Text,TextInput,View} from 'react-native'
import React,{memo,useEffect,useImperativeHandle,useState} from 'react'
import {t,vnd} from '../../core/i18n/vi'
import {rememberPlaces} from '../../core/places'
import {session} from '../../core/session/native'
import {type Filter,filters,locations,sorts} from '../../domain/catalog'
import {draft,validateDraft} from '../../domain/criteria'
import {Action} from '../ui/Action'
import {attr,attrIcon} from '../ui/labels'
import {SlideSheet} from '../ui/SlideSheet'
import {s} from '../ui/styles'
import {c} from '../ui/tokens'
import {Calendar} from './Calendar'
import {around,PlaceResults} from './PlaceResults'
import type {Editor,Form,Offer,Request,SheetControl} from './search-form'

const headings={dates:'Chọn ngày ở',location:'Bạn muốn đến đâu?',people:'Khách, phòng và ngân sách',filter:'Bộ lọc'}
/** Owns the open state, so opening a sheet never redraws the page behind it.
 * `pending` keeps a request made just before the page switches to another layout. */
export const SheetHost=memo(function SheetHost({control,pending,owner}:{control:React.Ref<SheetControl>,pending:React.RefObject<Request|undefined>,
  owner:React.RefObject<{value:Form,close:()=>void,apply:(v:Form)=>void}>}){
  const [request,show]=useState(pending.current)
  useImperativeHandle(control,()=>({show}),[])
  return request?<Sheet {...request} value={owner.current.value} close={()=>owner.current.close()} apply={v=>owner.current.apply(v)}/>:null
})
export function Sheet({kind,value,close,apply,continueSearch,offer}:{offer?:Offer,continueSearch?:boolean,kind:Editor,value:Form,close:()=>void,apply:(v:Form)=>void}){
  const [form,set]=useState(value),[query,type]=useState(''),[retry,reload]=useState(0)
  const [places,load]=useState<{id:string,label:string}[]|null>(),[issue,warn]=useState('')
  const filter:Filter=form.filters??filters
  useEffect(()=>{
    if(kind!=='location')return
    const controller=new AbortController()
    load(undefined)
    void session.port.send('locations','GET',undefined,{},controller.signal).then(async r=>{
      if(!r.ok)throw Error()
      const data=locations.parse((await r.json()).data)
      if(!controller.signal.aborted){rememberPlaces(data.items);load(data.items)}
    }).catch(()=>{if(!controller.signal.aborted)load(null)})
    return ()=>controller.abort()
  },[kind,retry])
  // A smaller group cannot fill more rooms than it has people.
  const people=(n:number)=>set({...form,guests:String(n),...(filter.rooms&&filter.rooms>n?{filters:{...filter,rooms:n}}:{})})
  const rooms=(n:number)=>{const {rooms:_,...rest}=filter;set({...form,filters:n?{...rest,rooms:n}:rest})}
  const choices=places
  function submit(leave:(after:()=>void)=>void){
    const {errors}=validateDraft(form)
    if(kind==='dates'){
      if(continueSearch&&(!form.checkIn||!form.checkOut))return warn('Chọn đủ ngày nhận và trả phòng.')
      if(errors.checkIn||errors.checkOut)return warn(t(errors.checkIn??errors.checkOut!))
      if(!!form.checkIn!==!!form.checkOut)return warn('Chọn đủ ngày nhận và trả phòng.')
    }
    if(kind==='people'&&(errors.guests||errors.budgetTotalVnd))return warn(t(errors.guests??errors.budgetTotalVnd!))
    leave(()=>apply(form))
  }
  // The destination sheet keeps one height, so loading and typing never resize it.
  return <SlideSheet key={kind} close={close} fill={kind==='location'}>{leave=><>
        <View style={s.row}><Text style={s.name}>{headings[kind]}</Text><Action title="Hủy" onPress={()=>leave(close)}/></View>
        <ScrollView keyboardShouldPersistTaps="handled" style={kind==='location'?{flex:1}:{flexShrink:1}} contentContainerStyle={{paddingVertical:12}}>
          <View style={{gap:12}}>
            {kind==='dates'&&<Calendar form={form} offer={offer} set={v=>{warn('');set(v)}}/>}
            {kind==='location'&&<>
              <TextInput accessibilityLabel="Tìm địa điểm" placeholder="Thành phố, điểm tham quan, khách sạn…" autoCorrect={false} style={s.input} value={query} onChangeText={type}/>
              {query.trim()?<PlaceResults query={query.trim()} pick={place=>leave(()=>apply(around(form,place)))}/>:
                places===undefined?<Text>Đang tải địa điểm…</Text>:places===null?<Action title="Lỗi tải địa điểm · Thử lại" onPress={()=>reload(retry+1)}/>:
                choices?.length?choices.map(x=><Action key={x.id} title={x.label} selected={!form.near&&x.id===(form.locationId??draft.locationId)}
                  onPress={()=>{const {near:_,...rest}=form;set({...rest,locationId:x.id,label:x.label})}}/>):<Text>Không có địa điểm trong danh mục</Text>}
            </>}
            {kind==='people'&&<>
              <View style={s.row}><Text style={s.label}>Số khách</Text>
                <Action title="−" label="Giảm khách" disabled={+form.guests<=1} onPress={()=>people(+form.guests-1)}/>
                <Text style={s.name}>{form.guests||'—'}</Text>
                <Action title="+" label="Thêm khách" disabled={+form.guests>=20} onPress={()=>people(+form.guests+1)}/>
              </View>
              <View style={s.row}><Text style={s.label}>Số phòng</Text>
                <Action title="−" label="Giảm phòng" disabled={!filter.rooms} onPress={()=>rooms((filter.rooms??0)-1)}/>
                <Text style={s.name}>{filter.rooms??'Tự chọn'}</Text>
                <Action title="+" label="Thêm phòng" disabled={(filter.rooms??0)>=Math.min(8,+form.guests||1)} onPress={()=>rooms((filter.rooms??0)+1)}/>
              </View>
              <Text style={s.note}>{filter.rooms?filter.rooms>1?'Tìm '+filter.rooms+' phòng trong cùng một khách sạn.':'Cả nhóm ở chung 1 phòng.':'TraVi chọn một phòng, hoặc ghép phòng khi cần.'}</Text>
              <Text style={s.label}>Ngân sách toàn kỳ (₫)</Text>
              <TextInput accessibilityLabel="Ngân sách" style={s.input} value={form.budgetTotalVnd} keyboardType="number-pad" onChangeText={v=>{warn('');set({...form,budgetTotalVnd:v})}}/>
              <Text style={s.note}>{form.budgetTotalVnd&&!validateDraft(form).errors.budgetTotalVnd?vnd(+form.budgetTotalVnd):'Để trống nếu không giới hạn ngân sách.'}</Text>
            </>}
            {kind==='filter'&&<>
              <Text style={s.name}>Sắp xếp</Text>
              <View style={s.row}>{sorts.map(([sort,title,icon])=><Action key={sort} selected={sort===filter.sort} icon={icon} title={title} onPress={()=>set({...form,filters:{...filter,sort}})}/>)}</View>
              {['mandatory','preferences'].map(group=>{
                const hard=group==='mandatory'
                return <View key={group} style={[s.line,{gap:12,paddingBottom:16}]}><Text style={s.name}>{hard?'Bắt buộc · đã xác nhận':'Ưu tiên · dùng để xếp hạng'}</Text>
                  <View style={[s.row,{justifyContent:'flex-start'}]}>{Object.keys(attr).map(k=>{
                    const has=hard?filter.mandatory.includes(k):filter.preferences.some(p=>p.attribute===k)
                    return <Action key={k} selected={has} icon={attrIcon[k]} title={attr[k]} label={(hard?'Bắt buộc ':'Ưu tiên ')+attr[k]} onPress={()=>set({...form,filters:hard?
                      {...filter,mandatory:has?filter.mandatory.filter(x=>x!==k):[...filter.mandatory,k]}:
                      {...filter,preferences:has?filter.preferences.filter(p=>p.attribute!==k):[...filter.preferences,{attribute:k,value:true,source:'FORM',analysisId:null}]}})}/>
                  })}</View></View>
              })}

            </>}
          </View>
        </ScrollView>
        {!!issue&&<Text accessibilityRole="alert" style={s.bad}>{issue}</Text>}
        <View style={[s.row,{paddingTop:8,borderTopWidth:1,borderColor:c.divider}]}>
          {kind==='filter'&&<Action outline title="Đặt lại" onPress={()=>set({...form,filters:{...filters,...(filter.rooms?{rooms:filter.rooms}:{})}})}/>}
          <View style={{flexGrow:1}}><Action title={continueSearch?"Xác nhận và tiếp tục":"Áp dụng"} solid disabled={kind==='location'&&!form.near&&!choices?.some(x=>x.id===(form.locationId??draft.locationId))} onPress={()=>submit(leave)}/></View></View>
  </>}</SlideSheet>
}
