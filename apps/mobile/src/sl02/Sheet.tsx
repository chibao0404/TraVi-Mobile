import React,{useEffect,useState} from 'react'
import {KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,Text,TextInput,View,useWindowDimensions} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import {session} from '../sl01/native'
import {draft,validateDraft} from '../sl01/session'
import {fold,rememberPlaces} from '../sl01/places'
import {initial} from '../sl01/state'
import {t,vnd} from '../sl01/vi'
import {nextDay,range,locations,filters} from './model'
import {Action,Motion,attr,dates,c,s,motionMs} from './ui'
export type Editor='dates'|'location'|'people'|'filter'
export type Form=typeof initial
const headings={dates:'Chọn ngày ở',location:'Bạn muốn đến đâu?',people:'Khách và ngân sách',filter:'Bộ lọc'}
function Calendar({form,set}:{form:Form,set:(v:Form)=>void}){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  const [month,move]=useState((!validateDraft(form).errors.checkIn&&form.checkIn||today).slice(0,7)+'-01')
  const {width,fontScale}=useWindowDimensions()
  const first=new Date(month),offset=(first.getUTCDay()+6)%7
  const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
  const size=Math.max(48,Math.floor((width-48)/7),Math.ceil(fontScale*26))
  const {checkIn:a,checkOut:b}=form
  return <>
    <Text style={s.label}>Nhận → Trả · Giờ Việt Nam</Text>
    <Text style={s.note}>{dates(a,b)}{a&&b&&b>a?' · '+(Date.parse(b)-Date.parse(a))/86400000+' đêm':''}</Text>
    <View style={s.row}>
      <Action title="‹" label="Tháng trước" disabled={month.slice(0,7)<=today.slice(0,7)} onPress={()=>move(nextDay(month,-1).slice(0,7)+'-01')}/>
      <Text style={s.name}>Tháng {first.getUTCMonth()+1}/{first.getUTCFullYear()}</Text>
      <Action title="›" label="Tháng sau" onPress={()=>move(nextDay(month,32).slice(0,7)+'-01')}/>
    </View>
    <ScrollView horizontal><View style={{width:size*7,flexDirection:'row',flexWrap:'wrap'}}>
      {['T2','T3','T4','T5','T6','T7','CN'].map(d=><Text key={d} style={[s.note,{width:size,textAlign:'center'}]}>{d}</Text>)}
      <View style={{width:size*offset}}/>
      {Array.from({length:days},(_,i)=>{
        const day=nextDay(month,i),active=day===a||day===b
        return <Pressable key={day} accessibilityRole="button" accessibilityLabel={day} disabled={day<today}
          accessibilityState={{selected:active,disabled:day<today}} onPress={()=>set({...form,...range(a,b,day)})}
          style={{width:size,height:size,alignItems:'center',justifyContent:'center',borderRadius:active?size/2:0,
            backgroundColor:active?c.brand:day>a&&day<b?c.brandTint:c.canvas}}>
          <Text style={[s.label,{color:active?'white':c.textPrimary,opacity:day<today?.28:1}]}>{i+1}</Text>
        </Pressable>
      })}
    </View></ScrollView>
    <Action title="Xóa ngày" onPress={()=>set({...form,checkIn:'',checkOut:''})}/>
  </>
}
export function Sheet({kind,value,close,apply,continueSearch}:{continueSearch?:boolean,kind:Editor,value:Form,close:()=>void,apply:(v:Form)=>void}){
  const [form,set]=useState(value),[query,type]=useState(''),[retry,reload]=useState(0)
  const [places,load]=useState<{id:string,label:string}[]|null>(),[issue,warn]=useState('')
  const filter=form.filters??filters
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
  const choices=places?.filter(x=>fold(x.label).includes(fold(query)))
  function submit(){
    const {errors}=validateDraft(form)
    if(kind==='dates'){
      if(continueSearch&&(!form.checkIn||!form.checkOut))return warn('Chọn đủ ngày nhận và trả phòng.')
      if(errors.checkIn||errors.checkOut)return warn(t(errors.checkIn??errors.checkOut!))
      if(!!form.checkIn!==!!form.checkOut)return warn('Chọn đủ ngày nhận và trả phòng.')
    }
    if(kind==='people'&&(errors.guests||errors.budgetTotalVnd))return warn(t(errors.guests??errors.budgetTotalVnd!))
    apply(form)
  }
  return <Modal visible transparent animationType="none" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:'#0006',justifyContent:'flex-end'}}>
      <SafeAreaView edges={['bottom','left','right']} style={{maxHeight:'92%',backgroundColor:c.canvas,borderTopLeftRadius:28,borderTopRightRadius:28,paddingHorizontal:16}}>
        <View style={s.row}><Text style={s.name}>{headings[kind]}</Text><Action title="Hủy" onPress={close}/></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingVertical:12}}>
          <Motion ms={motionMs.filterOpen}>
            {kind==='dates'&&<Calendar form={form} set={v=>{warn('');set(v)}}/>}
            {kind==='location'&&<>
              <TextInput accessibilityLabel="Tìm địa điểm" placeholder="Tìm địa điểm" style={s.input} value={query} onChangeText={type}/>
              {places===undefined?<Text>Đang tải địa điểm…</Text>:places===null?<Action title="Lỗi tải địa điểm · Thử lại" onPress={()=>reload(retry+1)}/>:
                choices?.length?choices.map(x=><Action key={x.id} title={x.label} selected={x.id===(form.locationId??draft.locationId)}
                  onPress={()=>set({...form,locationId:x.id,label:x.label})}/>):<Text>Không có địa điểm trong danh mục</Text>}
            </>}
            {kind==='people'&&<>
              <View style={s.row}><Text style={s.label}>Số khách</Text>
                <Action title="−" label="Giảm khách" disabled={+form.guests<=1} onPress={()=>set({...form,guests:String(+form.guests-1)})}/>
                <Text style={s.name}>{form.guests||'—'}</Text>
                <Action title="+" label="Thêm khách" disabled={+form.guests>=20} onPress={()=>set({...form,guests:String(+form.guests+1)})}/>
              </View>
              <Text style={s.label}>Ngân sách toàn kỳ (₫)</Text>
              <TextInput accessibilityLabel="Ngân sách" style={s.input} value={form.budgetTotalVnd} keyboardType="number-pad" onChangeText={v=>{warn('');set({...form,budgetTotalVnd:v})}}/>
              <Text style={s.note}>{form.budgetTotalVnd&&!validateDraft(form).errors.budgetTotalVnd?vnd(+form.budgetTotalVnd):'Để trống nếu không giới hạn ngân sách.'}</Text>
            </>}
            {kind==='filter'&&<>
              <Text style={s.name}>Sắp xếp</Text>
              <View style={s.row}>{['RELEVANCE','PRICE_ASC'].map(sort=><Action key={sort} selected={sort===filter.sort} title={sort==='RELEVANCE'?'Phù hợp':'Tổng giá tăng dần'} onPress={()=>set({...form,filters:{...filter,sort}})}/>)}</View>
              {['mandatory','preferences'].map(group=>{
                const hard=group==='mandatory'
                return <View key={group} style={[s.line,{gap:12,paddingBottom:16}]}><Text style={s.name}>{hard?'Bắt buộc · đã xác nhận':'Ưu tiên · dùng để xếp hạng'}</Text>
                  <View style={[s.row,{justifyContent:'flex-start'}]}>{Object.keys(attr).map(k=>{
                    const has=hard?filter.mandatory.includes(k):filter.preferences.some(p=>p.attribute===k)
                    return <Action key={k} selected={has} title={attr[k]} label={(hard?'Bắt buộc ':'Ưu tiên ')+attr[k]} onPress={()=>set({...form,filters:hard?
                      {...filter,mandatory:has?filter.mandatory.filter(x=>x!==k):[...filter.mandatory,k]}:
                      {...filter,preferences:has?filter.preferences.filter(p=>p.attribute!==k):[...filter.preferences,{attribute:k,value:true,source:'FORM',analysisId:null}]}})}/>
                  })}</View></View>
              })}

            </>}
          </Motion>
        </ScrollView>
        {!!issue&&<Text accessibilityRole="alert" style={s.bad}>{issue}</Text>}
        <View style={[s.row,{paddingTop:8,borderTopWidth:1,borderColor:c.divider}]}>
          {kind==='filter'&&<Action outline title="Đặt lại" onPress={()=>set({...form,filters})}/>}
          <View style={{flexGrow:1}}><Action title={continueSearch?"Xác nhận và tiếp tục":"Áp dụng"} solid disabled={kind==='location'&&!choices?.some(x=>x.id===(form.locationId??draft.locationId))} onPress={submit}/></View></View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>
}
