import {WeatherEntry} from '../sl05/Weather'
import {ScopeLabel,Decision} from '../sl03/Scope'
import {AppHeader,StackHeader} from '../sl01/Headers'
import {RoomCard,CompareToggle,ComparisonMatrix,attribute} from './Rooms'
import React,{useEffect,useRef,useState} from 'react'
import {Platform,BackHandler,Image,ScrollView,Text,View} from 'react-native'
import {useSelector} from 'react-redux'
import {browse,comparison,search,store,type State} from '../sl01/state'
import {session} from '../sl01/native'
import {validateDraft,toggle} from '../sl01/session'
import {vnd,localDate,t} from '../sl01/vi'
import {placeName} from '../sl01/places'
import {accept,canCompare,signature,hotelSchema,roomSchema,resultSchema,validResult,filters,nextDay,type Hotel,type Room,type Browse} from './model'
import {Action,Motion,Gallery,attr,dates,hero,labels,s,c,g,motionMs} from './ui'
import {Sheet,type Editor,type Form} from './Sheet'

const change=(data:Partial<Browse>)=>store.dispatch(browse.actions.change(data))
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
type Props={restored?:()=>void,gate:(a:'save'|'quote',selected?:string[])=>void,busy:boolean,children:React.ReactNode,scroll:React.MutableRefObject<number>,
  list:React.RefObject<ScrollView|null>,showForm:boolean,feedback:React.ReactNode,separate:(form:Form,update?:boolean)=>void,stay:()=>void,assistant:()=>void,invalid:(field:string)=>void,recover:(error:unknown)=>void}
export function Explore({restored,gate,busy,children,scroll,list,showForm,feedback,separate,stay,assistant,invalid,recover}:Props){
  const {page,result,roomId,key,dirty,origin,contextId,refreshResults}=useSelector((x:State)=>x.browse)
  const {localDraft:form,syncStatus}=useSelector((x:State)=>x.search)
  const ids=useSelector((x:State)=>x.comparison.ids)
  const [editor,open]=useState<Editor>(),[expanded,expand]=useState(showForm)
  const [decision,decide]=useState<Form>()
  const originStay=session.origin
  const badge=<ScopeLabel separate={()=>separate(form)} stay={stay}/>
  const choice=decision&&<Decision title="Nhu cầu khác với kỳ đã lưu" close={()=>decide(undefined)}>
    <Text style={s.note}>Tìm riêng để giữ nguyên {originStay?.label}. Nếu cập nhật kỳ, bạn sẽ chọn lại phương án và xác nhận trước khi lưu.</Text>
    <Action solid title="Tìm riêng" onPress={()=>{decide(undefined);separate(decision)}}/>
    <Action outline title="Cập nhật kỳ" onPress={()=>{decide(undefined);separate(decision,true)}}/>
  </Decision>
  useEffect(()=>{if(showForm)expand(true)},[showForm])
  const [status,setStatus]=useState<'idle'|'loading'|'error'|'stale'|'unavailable'>('idle')
  const [limitRoom,setLimitRoom]=useState('')
  const [notice,note]=useState(''),[detail,setDetail]=useState<Room>(),[hotel,setHotel]=useState<Hotel>()
  const [cachedAt,rememberTime]=useState('')
  const [reload,retry]=useState(0),[now,clock]=useState(Date.now)
  const [paging,setPaging]=useState<'idle'|'loading'|'error'>('idle')
  const seq=useRef(0),detailSeq=useRef(0)
  const {criteria,errors}=validateDraft(form)
  const stale=dirty||status==='stale'||syncStatus==='stale'||!!result&&(!criteria||signature(criteria)!==key||
    Date.parse(result.expiresAt)<=now||contextId!==session.context?.id||result.contextRevision!==session.context?.revision)
  const cards=result?.items??[],selected=cards.filter(x=>ids.includes(x.room.id))
  const active=cards.find(x=>x.room.id===roomId)
  const choose=(items:string[])=>store.dispatch(comparison.actions.choose({ids:items,resultSetId:result?.resultSetId,fingerprint:key??''}))
  const filter=form.filters??filters
  const nights=form.checkIn&&form.checkOut?(Date.parse(form.checkOut)-Date.parse(form.checkIn))/86400000:0
  const period=dates(form.checkIn,form.checkOut)
  const party=(form.guests||'—')+' khách · '+(form.budgetTotalVnd&&!errors.budgetTotalVnd?vnd(+form.budgetTotalVnd):'Chưa giới hạn')
  const can=canCompare(ids,cards.map(x=>x.room.id),stale)
  const ready=!stale&&status==='idle'&&!!result&&(page==='results'||page==='room'&&detail?.id===roomId)
  useEffect(()=>{change({ready})},[ready,page])
  function go(next:Browse['page'],id?:string){
    note('')
    if(page==='results'){seq.current++;setPaging('idle')}
    if(page==='results')change({scroll:scroll.current})
    change({ready:false,page:next,...(id?{roomId:id,origin:page==='compare'?'compare':'results'}:{})})
  }
  function back(){
    if(page==='room'&&originStay?.roomId===roomId){stay();return}
    seq.current++
    setStatus('idle')
    go(page==='hotel'?'room':page==='room'?origin:page==='compare'?'results':'start')
  }
  useEffect(()=>{
    const h=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(page==='start'){if(originStay){stay();return true}return false}
      back();return true
    })
    const y=page==='results'?store.getState().browse.scroll:0
    const frame=requestAnimationFrame(()=>list.current?.scrollTo({y,animated:false}))
    return ()=>{h.remove();cancelAnimationFrame(frame)}
  },[page,origin,originStay])
  useEffect(()=>()=>{seq.current++},[])
  useEffect(()=>{
    if(!result)return
    const timer=setTimeout(()=>clock(Date.now()),Math.max(0,Date.parse(result.expiresAt)-Date.now()+20))
    return ()=>clearTimeout(timer)
  },[result])
  useEffect(()=>{
    if(page!=='room'&&page!=='hotel'||!active||stale)return
    const token=++detailSeq.current,controller=new AbortController()
    const isRoom=page==='room',id=isRoom?active.room.id:active.room.hotelId
    setStatus('loading')
    if(isRoom)setDetail(undefined)
    void session.port.send((isRoom?'rooms/':'hotels/')+id,'GET',undefined,{},controller.signal).then(async response=>{
      if(isRoom&&response.status===404){if(token===detailSeq.current)setStatus('unavailable');return}
      if(!response.ok)throw Error()
      const {data}=await response.json()
      if(token!==detailSeq.current)return
      if(data.id!==id)throw Error()
      if(isRoom){
        const r=roomSchema.parse(data)
        if(!r.active||r.version!==active.room.version||r.hotelId!==active.room.hotelId){setStatus('stale');change({dirty:true});return}
        setDetail(r)
      }else {setHotel(hotelSchema.parse(data));rememberTime(new Date().toLocaleTimeString('vi-VN'))}
      setStatus('idle')
    }).catch(()=>{if(token===detailSeq.current)setStatus('error')})
    return ()=>{detailSeq.current++;controller.abort()}
  },[page,roomId,reload,result,stale])
  useEffect(()=>{
    if(status!=='idle'||!(page==='room'?detail:page==='hotel'?hotel:null))return
    const frame=requestAnimationFrame(()=>restored?.())
    return ()=>cancelAnimationFrame(frame)
  },[status,page,detail,hotel])
  async function find(value:Form,restore=false,append=false){
    const prior=append?result:undefined
    if(append&&(!prior?.nextCursor||paging==='loading'||stale))return
    const {criteria:q,errors:issues}=validateDraft(value)
    if(!q||!q.checkIn||!q.checkOut||!q.guests){
      expand(true)
      invalid(['checkIn','checkOut','guests','budgetTotalVnd'].find(k=>k in issues||(k!=='budgetTotalVnd'&&!value[k as keyof Form]))??'checkIn')
      note(!q?t(Object.values(issues)[0]!):!q.guests?'Hãy nhập số khách.':'Chọn đủ ngày nhận và trả phòng.')
      return
    }
    if(originStay&&!originStay.update&&signature(q)!==signature(originStay.criteria)){decide(value);return}
    const request=++seq.current,stamp=signature(q)
    note('')
    setPaging(append?'loading':'idle')
    if(!append)setStatus('loading')
    if(!restore&&!append)change({page:'results',scroll:0,ready:false})
    try{
      if(!append)await session.sync(q,originStay&&!originStay.update?originStay.id:null)
      if(request!==seq.current||session.origin!==originStay)return
      const ctx=session.context
      if(!ctx||signature(ctx.criteria)!==stamp)throw Error('CONTEXT_STALE')
      store.dispatch(search.actions.sync({context:ctx,status:'ready'}))
      const uid=session.port.uid(),generation=session.generation
      if(prior&&(ctx.id!==contextId||ctx.revision!==prior.contextRevision||stamp!==key||
        Date.parse(prior.expiresAt)<=Date.now()))throw Error('CONTEXT_STALE')
      const raw=await session.request<unknown>('contexts/'+ctx.id+'/search','POST',{expectedRevision:ctx.revision,limit:20,cursor:prior?.nextCursor??null})
      if(request!==seq.current)return
      if(uid!==session.port.uid()||generation!==session.generation)throw Error('obsolete')
      if(session.context!==ctx)throw Error('obsolete')
      const data=resultSchema.parse(raw)
      const current=validateDraft(store.getState().search.localDraft).criteria
      if(!current||signature(current)!==stamp||session.context?.id!==ctx.id||!accept(request,seq.current,data.contextRevision,session.context.revision)||
        !validResult(raw,q)||Date.parse(data.expiresAt)<=Date.now())throw Error('CONTEXT_STALE')
      if(prior){
        if(store.getState().browse.page!=='results')return
        if(store.getState().browse.result!==prior||data.resultSetId!==prior.resultSetId||
          data.expiresAt!==prior.expiresAt||data.nextCursor===prior.nextCursor)throw Error('RESULT_SET_EXPIRED')
        const items=new Map(prior.items.map(item=>[item.room.id,item]))
        for(const item of data.items)if(!items.has(item.room.id))items.set(item.room.id,item)
        change({result:{...data,items:Array.from(items.values())}})
        setPaging('idle')
        return
      }
      const allowed=data.items.map(x=>x.room.id)
      const keep=key===stamp?ids.filter(id=>allowed.includes(id)):[]
      store.dispatch(comparison.actions.choose({ids:keep,fingerprint:stamp,resultSetId:data.resultSetId}))
      change({result:data,contextId:ctx.id,key:stamp,dirty:false,
        ...(restore&&roomId&&!allowed.includes(roomId)?{page:'results'}:{})})
      clock(Date.now());setStatus('idle')
    }catch(e){
      if(request!==seq.current)return
      const code=e instanceof Error?e.message:''
      setPaging('idle')
      if(code==='expired'||code==='NOT_FOUND'||code==='FORBIDDEN'||code==='obsolete'){
        setStatus('idle')
        if(code==='obsolete')return
        change({page:'start',dirty:true,ready:false})
        recover(e)
        return
      }
      if(code==='CONTEXT_STALE'||code==='RESULT_SET_EXPIRED'){
        if(session.context&&session.context.revision!==result?.contextRevision)
          store.dispatch(search.actions.sync({context:session.context,status:'stale'}))
        change({dirty:true});setStatus('stale')
      }else if(append)setPaging('error')
      else setStatus('error')
    }
  }
  useEffect(()=>{
    if(!refreshResults||busy||page!=='results')return
    change({refreshResults:false})
    if(syncStatus!=='stale')void find(form)
  },[refreshResults,busy,page])
  useEffect(()=>{
    if(result&&page!=='start'&&session.context&&contextId!==session.context.id&&!dirty)void find(form,true)
  },[])
  function update(value:Form){
    open(undefined);note('')
    if(JSON.stringify(value)===JSON.stringify(form))return
    const changed=validateDraft(value).criteria
    if(page==='results'&&originStay&&!originStay.update&&changed&&signature(changed)!==signature(originStay.criteria)){
      decide(value);return
    }
    if(form.locationId!==value.locationId&&value.locationId!==criteria?.locationId)choose([])
    store.dispatch(search.actions.edit(value))
    if(result)change({dirty:true})
    if(page==='results'){
      if(!value.checkIn||!value.checkOut)go('start')
      else void find(value)
    }
  }
  function select(id:string){
    setLimitRoom('')
    if(ids.length===3&&!ids.includes(id)){setLimitRoom(id);return}
    note('');choose(toggle(ids,id))
  }
  const limit=(id:string)=>limitRoom===id&&ids.length===3?<Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.bad}>Chọn tối đa 3 phòng. Bỏ một phòng để chọn phòng khác.</Text>:null
  const message=notice?<Text accessibilityRole="alert" style={s.bad}>{notice}</Text>:null
  const sheet=editor?<Sheet kind={editor} value={form} close={()=>open(undefined)} apply={update}/>:null
  const filtersButton=<Action outline title="Bộ lọc" icon="tune-variant" onPress={()=>open('filter')}/>
  const datesButton=<Action outline={page==='results'} title={form.checkIn?period:'Chọn ngày ở'} label="Chọn ngày ở" icon="calendar-month-outline" onPress={()=>open('dates')}/>
  const people=<Action outline={page==='results'} title={party} icon="account-multiple-outline" onPress={()=>open('people')}/>
  const inset=Platform.OS==='ios'?g.contentInset.ios:g.contentInset.android
  if(page==='start')return <>
    <View style={{gap:10}}>
      <View style={{marginHorizontal:-inset,marginTop:-inset,minHeight:260,backgroundColor:c.textPrimary}}>
        <Image source={hero} style={{position:'absolute',width:'100%',height:'100%',opacity:.42}} accessibilityLabel="Phòng Gỗ · ảnh minh họa"/>
        <View style={{padding:inset,paddingBottom:60,gap:24}}>
          <AppHeader hero/>
          <Text accessibilityRole="header" style={[s.title,{color:'white',fontSize:32,lineHeight:40}]}>{t('home.title')}</Text>
        </View>
      </View>
      <View style={[s.panel,{marginTop:-32,marginHorizontal:6,shadowColor:'#000',shadowOpacity:.09,shadowRadius:10,elevation:3}]}>
        <View style={s.line}><Action title={form.label??placeName(form.locationId)??'Điểm đến'} icon="map-marker-outline" onPress={()=>open('location')}/></View>
        <View style={s.line}>{datesButton}</View>
        {people}
        <Action outline icon="tune-variant" title="Điều kiện bắt buộc" onPress={()=>open('filter')}/>
      </View>
        <Action title="Tìm phòng" solid icon="magnify" disabled={busy||syncStatus==='stale'} onPress={()=>void find(form)}/>
        <Action outline icon="message-outline" title="Hỏi trợ lý" onPress={assistant}/>
        {badge}{choice}
    </View>
    {message}{feedback}
    <View style={s.row}>{filtersButton}<Action expanded={expanded} title={expanded?'Thu gọn':'Nhập chi tiết'} onPress={()=>expand(!expanded)}/></View>
    {!!(filter.mandatory.length+filter.preferences.length)&&<Text style={s.note}>{labels(filter.mandatory)} · {labels(filter.preferences.map(p=>p.attribute))}</Text>}
    {expanded?children:showForm?<Action title="Kiểm tra lại bản nháp" onPress={()=>expand(true)}/>:null}
    {result&&<Action title={stale?'Kết quả cũ · Kiểm tra lại':'Xem lại kết quả'} onPress={()=>go('results')}/>}
    <Text style={s.note}>Danh mục minh họa · Giá và tồn phòng mô phỏng.</Text>
    <Action title={'Dùng kỳ mẫu '+dates(nextDay(today(),4),nextDay(today(),6))} onPress={()=>update({...form,checkIn:nextDay(today(),4),checkOut:nextDay(today(),6),guests:'2',budgetTotalVnd:'2000000'})}/>
    {sheet}
  </>
  const header=<>
    <StackHeader title={page==='results'?'Kết quả':page==='compare'?'So sánh cùng kỳ':page==='hotel'?'Khách sạn':'Chi tiết phòng'} back={back}/>
    {badge}{choice}{feedback}
    {page==='results'&&status!=='loading'&&filtersButton}
  </>
  if(status==='loading'||refreshResults&&page==='results')return <>{header}<Text accessibilityLiveRegion="polite">{page==='results'?'Đang tìm phòng…':'Đang tải thông tin…'}</Text></>
  if(status==='unavailable')return <>{header}<Text>Phòng không còn phù hợp cho kỳ này</Text><Action title="Tìm lại" onPress={()=>void find(form)}/></>
  if(status==='error')return <>{header}<Text style={s.bad}>Chưa tải được dữ liệu. Kiểm tra kết nối.</Text>
    {page==='hotel'&&hotel?.id===active?.room.hotelId&&hotel&&<Text>{hotel.name} · {hotel.address} · Dữ liệu đã lưu lúc {cachedAt}</Text>}
    <Action title="Thử lại" solid onPress={()=>page==='results'?void find(form):retry(reload+1)}/>{sheet}</>
  if(stale||!result)return <>{header}<Text style={s.name}>Cần kiểm tra lại ngày, giá và phòng đã chọn.</Text>
    <Action title="Sửa nhu cầu" onPress={()=>go('start')}/>
    {syncStatus!=='stale'&&<Action title="Tìm lại" solid onPress={()=>void find(form)}/>}{sheet}</>
  const match=(x:typeof cards[number])=><>
    {!!x.matched.length&&<Text style={s.label}>Khớp · {labels(x.matched)}</Text>}
    {!!x.unmatched.length&&<Text style={s.note}>Không khớp · {labels(x.unmatched)}</Text>}
    {!!x.unknown.length&&<Text style={s.note}>Chưa rõ · {labels(x.unknown)}</Text>}
    {!!(x.unknown.length+x.unmatched.length)&&<Text style={s.note}>{x.matched.length?'Khớp một phần':'Chưa có ưu tiên khớp'}</Text>}
  </>
  const weather=(kind:'hotel'|'room',id:string)=>criteria&&contextId&&result&&!stale?
    <WeatherEntry origin={{kind,id,contextId,version:result.contextRevision,locationId:criteria.locationId,
      checkIn:criteria.checkIn,checkOut:criteria.checkOut}} choose={()=>{go('start');open('dates')}}/>:null
  const info=<Text style={s.note}>{period} · {form.guests} khách</Text>
  if(page==='results')return <>{header}<Text style={s.title}>{form.label??placeName(form.locationId)??'Điểm đến'} · {cards.length} phòng</Text>
    <View style={{gap:8,paddingBottom:12,borderBottomWidth:1,borderColor:c.divider}}>{datesButton}{people}</View>

    {message}
    {!!filter.mandatory.length&&<Text style={s.note}>Bắt buộc · {labels(filter.mandatory)}</Text>}
    {!cards.length&&<><Text style={s.name}>Chưa có phòng đáp ứng các điều kiện này</Text>
      <Text style={s.note}>Thử chỉnh ngày ở, ngân sách hoặc bộ lọc. Các điều kiện vẫn được giữ nguyên.</Text>
      <Action title="Sửa nhu cầu" onPress={()=>go('start')}/></>}
    {cards.map(item=><View key={item.room.id}><RoomCard item={item} feedback={limit(item.room.id)} selected={ids.includes(item.room.id)}
      open={()=>go('room',item.room.id)} toggle={()=>select(item.room.id)} save={busy||stale?undefined:()=>gate('save',[item.room.id])}/></View>)}
    {result.nextCursor&&<Action title={paging==='loading'?'Đang tải…':paging==='error'?'Thử tải thêm':'Xem thêm phòng'}
      disabled={paging==='loading'} onPress={()=>void find(form,false,true)}/>}
    {sheet}
  </>
  if(page==='compare')return <>{header}{info}
    {can&&<Action outline title={'Lưu '+ids.length+' phương án'} disabled={busy||stale} onPress={()=>gate('save',ids)}/>}
    {!can?<Text>Chọn thêm một phòng để so sánh</Text>:<ComparisonMatrix items={selected} choose={id=>go('room',id)} remove={select}/>}
    {can&&selected.map(item=><Action key={item.room.id} outline title={'Báo giá · '+item.room.name} disabled={busy||stale} onPress={()=>gate('quote',[item.room.id])}/>)}
  </>
  if(!active)return <>{header}<Text>Phòng không còn phù hợp cho kỳ này</Text></>
  const heroBack=<>{header}<Gallery room={active.room}/></>
  if(page==='hotel')return <>{heroBack}<Text style={s.note}>Ảnh phòng minh họa · {active.room.name}</Text>{hotel?.id===active.room.hotelId&&<>
    <Text style={s.title}>{hotel.name}</Text>
    <View style={[s.line,{gap:8,paddingBottom:18}]}>
    <Text style={s.name}>Thông tin cơ sở</Text>
    <Text>{hotel.location.label} · {hotel.address}</Text>
    <Text style={s.note}>{hotel.description??'Chưa có mô tả cơ sở'}</Text>
    <Text>Nhận phòng {hotel.checkInTime} · Trả phòng {hotel.checkOutTime}</Text>
    </View>
    {weather('hotel',hotel.id)}
    <Text style={s.name}>Phòng phù hợp đã tải cho kỳ này</Text>
    {cards.filter(item=>item.room.hotelId===hotel.id&&hotel.roomIds.includes(item.room.id)).map(item=>
      <RoomCard key={item.room.id} item={item} feedback={limit(item.room.id)} selected={ids.includes(item.room.id)} toggle={()=>select(item.room.id)} save={busy||stale?undefined:()=>gate('save',[item.room.id])} open={()=>change({page:'room',roomId:item.room.id,ready:false})}/>)}
  </>}</>
  return <>{heroBack}{detail?.id===active.room.id&&<Motion ms={motionMs.roomDetail}>

    <View style={{backgroundColor:c.canvas,borderRadius:22,marginHorizontal:-inset,marginTop:detail.images.length?-32:0,padding:inset,gap:8}}>
      <View style={s.row}>
        <Text style={[s.title,{flexGrow:1,flexBasis:140,flexShrink:1}]}>{detail.name}</Text>
        <View style={{marginLeft:'auto',maxWidth:'100%'}}>
          <CompareToggle compact selected={ids.includes(detail.id)} toggle={()=>select(detail.id)}/>
        </View>
      </View>
      {limit(detail.id)}
      {info}
    <Action outline title={active.hotelName+' · '+(form.label??placeName(form.locationId)??'Điểm đến')} icon="chevron-right" onPress={()=>go('hotel')}/>
    </View>
    <View style={[s.line,{gap:12,paddingBottom:16}]}>
    <Text style={s.name}>Thông tin phòng</Text>
    <Text>{detail.capacity} khách · {detail.description??'Chưa có mô tả phòng'}</Text>
    {message}
    {match(active)}
    {weather('room',detail.id)}
    <Text style={s.label}>Tiện nghi</Text>
    {Object.keys(attr).map(k=><View key={k} style={s.row}><Text>{attr[k]}</Text><Text style={s.note}>{attribute(detail,k)}</Text></View>)}
    </View>
    <View style={{gap:8,backgroundColor:c.surfaceSubtle,padding:16,borderRadius:16}}>
    <Text style={s.name}>Chính sách · v{detail.policy.version}</Text>
    <Text>{detail.policy.summary}</Text>
    <Text style={s.note}>Dữ liệu mẫu · Giá tham khảo, chưa giữ chỗ</Text>
    </View>
  </Motion>}</>
}
export function CatalogDock({gate,scroll}:Pick<Props,'gate'|'scroll'>){
  const view=useSelector((x:State)=>x.browse)
  const ids=useSelector((x:State)=>x.comparison.ids)
  const {result,page}=view
  if(!view.ready||!result||view.dirty||Date.parse(result.expiresAt)<=Date.now())return null
  if(page==='results'&&ids.length){
    const eligible=canCompare(ids,result.items.map(x=>x.room.id),false)
    return <View style={s.dock}><Motion ms={motionMs.comparisonOrDraft} key={ids.length}>
      <Text style={s.label}>Đã chọn {ids.length} phòng · Tối đa 3</Text>
      <Action title={'So sánh · '+ids.length+'/3'} solid disabled={!eligible} onPress={()=>{
        if(eligible&&Date.parse(result.expiresAt)>Date.now())change({scroll:scroll.current,page:'compare',ready:false})
      }}/>
    </Motion></View>
  }
  const card=result.items.find(x=>x.room.id===view.roomId)
  if(page!=='room'||!card)return null
  return <View style={s.dock}>
    <Text style={s.price}>{vnd(card.price.totalVnd)}</Text>
    <Text style={s.note}>Toàn kỳ {card.price.nights.length} đêm · Đã gồm thuế, phí</Text>
    <View style={s.row}>
      <Action outline title="Lưu kỳ nghỉ" onPress={()=>gate('save')}/>
      <Action title="Xem báo giá" solid onPress={()=>gate('quote')}/>
    </View>
  </View>
}
