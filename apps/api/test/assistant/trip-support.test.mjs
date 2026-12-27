import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {schemas} from '../../dist/core/contract.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {bookingText} from '../../dist/modules/assistant/chat/booking-chat.js'
import {compareText,hotelsIn,namesIn,pointed} from '../../dist/modules/assistant/chat/compare-chat.js'
import {basicTips,reject,sift} from '../../dist/modules/assistant/chat/weather-tips.js'
import {namedStay,stayWeatherText} from '../../dist/modules/assistant/chat/weather-chat.js'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {WeatherService} from '../../dist/modules/weather/weather.service.js'
import {watchText} from '../../dist/modules/assistant/chat/watch-chat.js'
import {change,checkPrices} from '../../dist/modules/price-watch/price-check.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'

const DAY=86400000,day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*DAY)
function errors(rule,x,at='$'){
  if(rule.$ref)return errors(schemas[rule.$ref.split('/').pop()],x,at)
  if(rule.anyOf)return rule.anyOf.some(r=>!errors(r,x,at).length)?[]:[at+' anyOf']
  if(rule.enum&&!rule.enum.includes(x))return [at+' enum '+x]
  if(rule.type==='array')return !Array.isArray(x)||x.length>(rule.maxItems??Infinity)?[at+' array']:x.flatMap((v,i)=>errors(rule.items,v,at+'['+i+']'))
  if(rule.type==='object')return x===null||typeof x!=='object'?[at]:[...rule.required.filter(k=>!Object.hasOwn(x,k)).map(k=>at+'.'+k+' missing'),
    ...Object.keys(x).flatMap(k=>rule.properties[k]?errors(rule.properties[k],x[k],at+'.'+k):[at+'.'+k+' extra'])]
  const kind=x===null?'null':typeof x,same=rule.type==='integer'?Number.isSafeInteger(x):kind===rule.type
  return same&&(kind!=='string'||x.length<=(rule.maxLength??Infinity))?[]:[at+' '+kind]
}
test('each question goes to its own path',()=>{
  for(const [text,open,want] of [['Mình muốn nhận phòng sớm lúc 10h',true,true],['Cho mình thêm giường phụ',true,true],['Đơn này hoàn tiền thế nào?',true,true],['Cho mình gặp nhân viên',false,true],
    ['Khách sạn có nhân viên thân thiện không?',false,false],['Khách sạn có cho hủy miễn phí không?',false,false],['Đổi ngày cho đơn đặt phòng của mình',false,true],['Đổi ngày sang 12/1',false,false],
    ['Xem thời tiết kỳ lưu trú',true,false],['Xem trạng thái đặt phòng',true,false]])assert.equal(bookingText(text,open),want,text)
  for(const [text,want] of [['Vì sao Golf 1 Hotel đắt hơn?',true],['Nâng hạng phòng giúp mình',true],['Tìm phòng rẻ hơn',false],['Lên lịch trình 3 ngày 2 đêm',false]])assert.equal(compareText(text),want,text)
  for(const [text,name,want] of [['vi sao intercontinental dat hon','InterContinental Danang Sun Peninsula',true],['novotel danang','Novotel Danang Premier Han River',true],['gan bien','Khách sạn Biển Ngọc Quy Nhơn',false],
    ['khach san bien ngoc','Khách sạn Biển Ngọc Quy Nhơn',true],['intercontinental','Hotel Continental Saigon',false],['khach san da lat','Empress Hotel Đà Lạt',false],['ky nghi','Kỳ Hòa Hotel',false]])assert.equal(namesIn(text,name),want,text+' / '+name)
  for(const [text,want] of [['Theo dõi giá phòng này',true],['Báo mình khi giảm giá',true],['Theo dõi thời tiết',false],['Đừng theo dõi giá nữa',false],['Tìm phòng giảm giá',false]])assert.equal(watchText(text),want,text)
})
test('a comparison finds the hotels meant and the places pointed at',()=>{
  const h=(name,l)=>({id:name,name,locationId:l,location:{label:l}}),all=[h('Golden Era Hotel Vũng Tàu','VT'),h('Golden Sun Hotel Đà Lạt','DL'),h('MerPerle Đà Lạt Hotel','DL'),h('Golden Boutique Hotel Măng Đen','MD')]
  const names=(q,seen=[])=>hotelsIn(q,all,'HA',new Set(seen)).map(x=>x.name)
  assert.deepEqual(names('so sanh golden sun voi merperle'),['Golden Sun Hotel Đà Lạt','MerPerle Đà Lạt Hotel']);assert.deepEqual(names('merperle voi golden sun'),['MerPerle Đà Lạt Hotel','Golden Sun Hotel Đà Lạt'])
  assert.deepEqual(names('golden va merperle',['Golden Boutique Hotel Măng Đen'])[0],'Golden Boutique Hotel Măng Đen')
  for(const [q,want] of [['so sanh 2 phong dau tien di',[0,1]],['so sanh phong 1 va 3',[0,2]],['so sanh cai dau voi cai cuoi',[0,4]],['so sanh 2 phong cuoi',[3,4]],['so sanh hai khach san nay',[]]])assert.deepEqual(pointed(q,5),want,q)
})
test('weather proposals are checked against forecast, opening hours and the saved trip',()=>{
  const d=(alias,rain,more={})=>({alias,date:'2027-01-0'+alias[1],rain,minC:15,maxC:24,heavy:false,from:'08:00',to:'20:00',...more})
  const ask={version:'weather-v1',text:'',days:[d('d1',80),d('d2',10),d('d3',null),d('d4',90,{to:'12:00'})],planned:[{alias:'s1',day:'d1',name:'Thác'}],canChangeDates:true,accepted:[],rejected:[],
    places:[{alias:'p1',name:'Bảo tàng',outdoor:false,open:[['07:30','17:00']]},{alias:'p2',name:'Hồ',outdoor:true,open:[['00:00','23:59']]},{alias:'p3',name:'Chợ đêm',outdoor:false,open:[['17:00','22:00']]}]}
  const tip=(day,kind,more={})=>({day,kind,place:null,instead:null,item:null,...more}),why=(...a)=>reject(tip(...a),ask,[])
  assert.equal(why('d1','VISIT',{place:'p1',instead:'s1'}),null);assert.equal(why('d1','VISIT',{place:'p2'}),'OUTDOOR_IN_RAIN');assert.equal(why('d2','VISIT',{place:'p1'}),'NOT_NEEDED')
  assert.equal(why('d2','VISIT',{place:'p2'}),null);assert.equal(why('d3','VISIT',{place:'p1'}),'NO_FORECAST');assert.equal(why('d4','VISIT',{place:'p3'}),'CLOSED_THEN')
  assert.equal(why('d4','VISIT',{place:'p1',instead:'s1'}),'NOT_PLANNED');assert.equal(why('d9','VISIT',{place:'p1'}),'UNKNOWN_DAY');assert.equal(why('d1','VISIT',{place:'p9'}),'UNKNOWN_PLACE')
  assert.equal(reject({day:'d2',kind:'VISIT',place:'p2',instead:null,item:null},{...ask,days:ask.days.map(x=>x.alias==='d2'?{...x,rain:59}:x)},[]),'OUTDOOR_IN_RAIN')
  assert.equal(why('d1','PACK',{item:'SUN'}),'NOT_NEEDED');assert.equal(why('d1','PACK',{item:'JACKET'}),null);assert.equal(why('d1','DATE_CHANGE'),'NOT_SEVERE')
  assert.throws(()=>sift({tips:'x'},ask));assert.throws(()=>sift({tips:[{day:'d1',kind:'CANCEL_BOOKING'}]},ask))
  for(const t of basicTips(ask).tips)assert.equal(reject(t,ask,[]),null)
  for(const [text,open,want] of [['Xem thời tiết kỳ lưu trú',true,true],['Xem thời tiết kỳ lưu trú',false,true],['Thời tiết chuyến đi của mình',false,true],['Trời có mưa không, mang theo gì?',true,true],['Thời tiết Đà Lạt cuối tuần',false,false],['Thời tiết cho đơn đã đặt của mình',false,true],['Mua vé ở đâu?',true,false],['Theo dõi thời tiết',true,false]])assert.equal(stayWeatherText(text,open),want,text)
  const stay=(title,ask)=>({choice:{title,ask}}),list=[stay('Sen','Xem thời tiết kỳ ở Sen 01/01–03/01'),stay('Sen','Xem thời tiết kỳ ở Sen 05/01–06/01'),stay('Biển','Xem thời tiết lịch trình Biển 07/01–08/01')]
  assert.equal(namedStay('Xem thời tiết kỳ ở Sen 05/01–06/01',list),list[1]);assert.equal(namedStay('thời tiết Sen',list),undefined);assert.equal(namedStay('Thời tiết chuyến đi Biển',list),list[2])
})
test('only a real change is told, and the same price once a day',()=>{
  const now=new Date(),w={lastVnd:1000n,lastLeft:5,noticeKind:null,noticeVnd:null,noticedAt:null}
  assert.equal(change(w,900n,5,now),'DROP');assert.equal(change(w,1100n,5,now),null);assert.equal(change(w,1000n,2,now),'LOW');assert.equal(change({...w,lastLeft:2},1000n,1,now),null)
  assert.equal(change(w,900n,0,now),'SOLD_OUT');assert.equal(change({...w,lastLeft:0},1000n,0,now),null)
  const told={...w,noticeKind:'DROP',noticeVnd:900n,noticedAt:new Date(now-3600000)}
  assert.equal(change(told,900n,5,now),null);assert.equal(change(told,800n,5,now),'DROP');assert.equal(change({...told,noticedAt:new Date(now-2*DAY)},900n,5,now),'DROP')
})
test('budget, comparison, price watch and hotel requests use real rows',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),root=await app.getUrl()+'/api/v1/'
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const call=async(who,path,method='GET',body)=>{
    const r=await fetch(root+path,{method,headers:{'content-type':'application/json','Idempotency-Key':randomUUID(),authorization:who},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const dalat=await db.location.findFirstOrThrow({where:{label:'Đà Lạt'}})
  const criteria={sort:'RELEVANCE',locationId:dalat.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd:null,mandatory:[],preferences:[]}
  const scope={stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null}
  let n=0
  const open=async(who,s=scope,c=criteria)=>{const made=await call(who,'contexts','POST',{scope:s,criteria:c});assert.equal(made.status,201,JSON.stringify(made));return made.data}
  async function guest(kind='REGISTERED'){
    const key='u'+n++,row=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}})
    users[key]={...row,expiresAt:Date.now()+3600000}
    const g={key,id:row.id,ctx:await open(key)}
    g.say=async text=>{
      const turnId=randomUUID(),sent=await call(key,'assistant/turns','POST',{turnId,contextId:g.ctx.id,contextRevision:g.ctx.revision,text,inputSource:'TEXT',analysisId:null,resultSetId:null})
      assert.equal(sent.status,202,JSON.stringify(sent))
      for(let i=0;i<400;i++){const {data}=await call(key,'assistant/turns/'+turnId);if(data.state!=='PROCESSING'){
        assert.equal(data.state,'COMPLETED',data.errorCode);assert.deepEqual(errors({$ref:'#/AssistantResponse'},data.response),[]);return {...data.response,turnId}}
        await new Promise(r=>setTimeout(r,25))}
      throw Error('timeout')
    }
    return g
  }
  const search=async g=>(await call(g.key,'contexts/'+g.ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data.items
  async function book(g,roomId){
    const q=await call(g.key,'quotes','POST',{contextId:g.ctx.id,contextRevision:1,roomId,stayId:null,expectedStayRevision:null});assert.equal(q.status,201,JSON.stringify(q))
    const b=await call(g.key,'bookings','POST',{quoteId:q.data.id,contextRevision:1,acceptedPolicyVersion:q.data.policy.version});assert(b.status<300,JSON.stringify(b))
    return b.data
  }
  await t.test('a trip fits its whole budget at the high end when that is possible',async()=>{
    const ask=budgetTotalVnd=>call('u0','trips/preview','POST',{locationId:dalat.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd,interests:[],pace:'NORMAL',roomId:null,excludeIds:[]})
    await guest()
    const free=(await ask(null)).data,high=p=>p.costs.lodgingVnd+p.costs.extraMaxVnd
    assert.deepEqual(errors({$ref:'#/TripPlan'},free),[])
    assert.ok(free.costs.foodMaxVnd<=free.costs.extraMaxVnd&&free.costs.foodMinVnd<=free.costs.foodMaxVnd)
    const lowest=Math.min(...(await search({key:'u0',ctx:(await call('u0','contexts','POST',{scope,criteria})).data})).map(x=>x.price.totalVnd))
    let fitted=0
    for(const extra of [600000,1200000,2500000,5000000]){
      const {data}=await ask(lowest+extra)
      if(high(data)<=lowest+extra){fitted++;assert.ok(!data.warnings.some(w=>w.startsWith('BUDGET')))}
      else assert.ok(data.warnings.some(w=>w.startsWith('BUDGET')),'an overrun is always said')
      assert.ok(data.days.every(d=>d.items.length))
    }
    assert.ok(fitted>=2,'fitted '+fitted)
  })
  await t.test('two hotels are compared by catalog facts and an upgrade stays in the hotel',async()=>{
    const g=await guest(),items=await search(g),[a,b]=[...new Map(items.map(x=>[x.room.hotelId,x])).values()]
    const r=await g.say('Vì sao '+a.hotelName+' và '+b.hotelName+' chênh giá?')
    assert.equal(r.roomCards.length,2);const [x,y]=r.roomCards
    assert.ok(x.price.totalVnd>=y.price.totalVnd)
    if(x.price.totalVnd>y.price.totalVnd)assert.ok(r.summary.includes((x.price.totalVnd-y.price.totalVnd).toLocaleString('vi-VN')))
    assert.match(r.summary,/chưa có diện tích, bữa sáng và đánh giá/)
    for(const f of r.fit)for(const line of f.reasons.filter(l=>/^Có /.test(l)))assert.ok(r.roomCards.find(k=>k.room.id===f.roomId).room.attributes.some(z=>z.value===true),line)
    const up=await g.say('Nâng hạng phòng giúp mình')
    if(up.roomCards.length){assert.equal(up.roomCards[0].room.hotelId,up.roomCards[1].room.hotelId);assert.ok(up.roomCards[0].price.totalVnd>up.roomCards[1].price.totalVnd)}
    else assert.match(up.summary,/không còn hạng phòng nào/)
  })
  await t.test('combos of an earlier answer are compared and their hotel opens with its combos, also after the city changed',async()=>{
    const g=await guest(),six={...criteria,guests:10}
    g.ctx=await open(g.key,scope,six)
    const list=await g.say('Tìm khách sạn gần trung tâm'),shown=[...(list.sponsored??[]).map(x=>x.card),...list.roomCards]
    assert.ok(shown.length>1&&shown.every(x=>x.combo),JSON.stringify(shown.map(x=>x.hotelName)))
    const check=(r,want)=>{assert.equal(r.roomCards.length,2,r.summary);assert.ok(r.roomCards.every(x=>x.combo));assert.deepEqual(r.roomCards.map(x=>x.hotelName).sort(),want.map(x=>x.hotelName).sort());assert.match(r.summary,/đủ chỗ cho 10 khách/)}
    check(await g.say('so sánh 2 phòng đầu tiên đi'),shown.slice(0,2))
    // An answer with one hotel in between is no list to compare.
    assert.equal((await g.say('Khách sạn '+shown[1].hotelName+' thế nào?')).roomCards.length,1)
    check(await g.say('so sánh giúp mình'),shown.slice(0,2))
    const page=(await call(g.key,'contexts/'+g.ctx.id+'/hotels/'+shown[0].room.hotelId+'/rooms')).data
    assert.ok(page.rooms.length);assert.ok(page.combos.every(x=>x.hotelName===shown[0].hotelName&&x.guests===10));assert.ok(page.combos.some(x=>x.totalVnd===shown[0].price.totalVnd))
    // Another city now. Asking again goes back to the needs of that answer by itself.
    const other=await db.location.findFirstOrThrow({where:{id:{not:dalat.id}}}),patch=async body=>{const r=await call(g.key,'contexts/'+g.ctx.id,'PATCH',{expectedRevision:g.ctx.revision,scope,...body});assert.equal(r.status,200,JSON.stringify(r));g.ctx=r.data}
    await patch({criteria:{...six,locationId:other.id,guests:2},source:'FORM',proposalId:null})
    const ask='So sánh '+shown[0].hotelName+' với '+shown[1].hotelName,back=await g.say(ask)
    assert.equal(back.proposedPatch.requiresConfirmation,false);assert.deepEqual([back.proposedPatch.criteria.locationId,back.proposedPatch.criteria.guests],[dalat.id,10])
    await patch({criteria:back.proposedPatch.criteria,source:'CHAT_CONFIRMED',proposalId:back.proposedPatch.proposalId})
    check(await g.say(ask),shown.slice(0,2))
  })
  await t.test('a price watch follows real rates and stock, and belongs to its guest',async()=>{
    const g=await guest(),other=await guest(),visitor=await guest('GUEST'),[card]=await search(g)
    assert.match((await visitor.say('Theo dõi giá '+card.hotelName)).summary,/đăng nhập/)
    assert.equal((await call(visitor.key,'price-watches')).status,403)
    assert.match((await g.say('Theo dõi giá '+card.hotelName)).summary,/đang theo dõi/)
    const [w]=(await call(g.key,'price-watches')).data.items
    assert.equal(w.hotelName,card.hotelName);assert.equal(w.checkIn,day(4))
    const again=await call(g.key,'price-watches','POST',{roomId:w.roomId,checkIn:w.checkIn,checkOut:w.checkOut});assert.equal(again.data.id,w.id)
    const mine=async()=>(await call(g.key,'notices')).data.items.filter(x=>x.kind==='PRICE')
    await checkPrices(db);assert.equal((await mine()).length,0)
    const night={roomId_date:{roomId:w.roomId,date:new Date(day(4))}},rate=await db.rateDay.findUniqueOrThrow({where:night})
    await db.rateDay.update({where:night,data:{baseVnd:rate.baseVnd-50000n,version:{increment:1}}})
    await checkPrices(db);await checkPrices(db)
    const [drop]=await mine();assert.match(drop.title,/giảm giá/);assert.deepEqual(errors({$ref:'#/Notice'},drop),[])
    assert.ok(drop.body.includes((w.lastVnd-50000).toLocaleString('vi-VN')));assert.equal(drop.stay.roomId,w.roomId)
    await db.rateDay.update({where:night,data:{baseVnd:rate.baseVnd}})
    await db.inventoryDay.update({where:night,data:{held:0,confirmed:(await db.inventoryDay.findUniqueOrThrow({where:night})).capacity}})
    await checkPrices(db);assert.match((await mine())[0].title,/đã hết/)
    assert.equal((await call(other.key,'price-watches/'+w.id,'DELETE')).status,200);assert.equal((await call(g.key,'price-watches')).data.items.length,1)
    assert.equal((await call(g.key,'price-watches/'+w.id,'DELETE')).data.items.length,0)
    for(const bad of [{roomId:'x',checkIn:day(1),checkOut:day(2)},{roomId:w.roomId,checkIn:day(-3),checkOut:day(1)},{roomId:w.roomId,checkIn:day(3),checkOut:day(3)}])assert.equal((await call(g.key,'price-watches','POST',bad)).status,400)
    await db.inventoryDay.update({where:night,data:{confirmed:0}})
  })
  await t.test('a request reaches only the hotel of the booking and comes back answered',async()=>{
    const g=await guest(),other=await guest(),staff=await guest(),rival=await guest(),items=await search(g),card=items[0],far=items.find(x=>x.room.hotelId!==card.room.hotelId)
    await db.hotelPartner.createMany({data:[{userId:staff.id,hotelId:card.room.hotelId},{userId:rival.id,hotelId:far.room.hotelId}]})
    assert.match((await g.say('Cho mình gặp nhân viên')).summary,/chưa có đơn/)
    const b=await book(g,card.room.id),before=await db.booking.findUniqueOrThrow({where:{id:b.id}})
    g.ctx=await open(g.key,{...scope,bookingId:b.id},before.criteriaSnapshot)
    const cancel=await g.say('Đơn này hủy có được hoàn tiền không?')
    assert.ok(cancel.summary.includes(before.policySnapshot.summary.replace(/\.$/,'')));assert.match(cancel.summary,/chưa thu tiền/);assert.equal(cancel.request,undefined)
    const early=await g.say('Mình đến sớm, xin nhận phòng sớm lúc 10 giờ')
    assert.equal(early.request.kind,'EARLY_CHECK_IN');assert.deepEqual(early.request.context,['Đơn này hủy có được hoàn tiền không?'])
    assert.equal(await db.bookingRequest.count(),0,'nothing is sent before the guest agrees')
    const path='bookings/'+b.id+'/requests',body={kind:'EARLY_CHECK_IN',message:early.request.message,turnId:early.turnId}
    assert.equal((await call(other.key,path,'POST',body)).status,404);assert.equal((await call(other.key,path)).status,404)
    const [one,two]=await Promise.all([call(g.key,path,'POST',body),call(g.key,path,'POST',body)])
    assert.equal(one.status,200,JSON.stringify(one));assert.equal(two.data.id,one.data.id);assert.deepEqual(one.data.context,early.request.context)
    assert.match((await g.say('Xin nhận phòng sớm nhé')).summary,/đang chờ trả lời/)
    assert.equal((await call(rival.key,'partner/requests')).data.items.length,0);assert.equal((await call(g.key,'partner/requests')).status,403)
    const [seen]=(await call(staff.key,'partner/requests')).data.items
    assert.deepEqual(errors({$ref:'#/PartnerRequest'},seen),[]);assert.ok(!JSON.stringify(seen).includes(g.id))
    const answer={accepted:true,reply:'Bạn nhận phòng từ 10:30 nhé.'},to='partner/requests/'+seen.id+'/answer'
    assert.equal((await call(rival.key,to,'POST',answer)).status,404)
    assert.equal((await call(staff.key,to,'POST',{...answer,reply:'  '})).status,400)
    assert.equal((await call(staff.key,to,'POST',answer)).data.status,'ACCEPTED');assert.equal((await call(staff.key,to,'POST',answer)).status,409)
    const told=(await call(g.key,'notices')).data.items.find(x=>x.kind==='REQUEST')
    assert.ok(told.body.includes(answer.reply));assert.equal(told.bookingId,b.id)
    const after=await db.booking.findUniqueOrThrow({where:{id:b.id}})
    assert.deepEqual([after.checkIn,after.checkOut,after.totalVnd,after.version],[before.checkIn,before.checkOut,before.totalVnd,before.version])
    await db.bookingRequest.deleteMany({where:{bookingId:b.id}})
    // The weather of this stay: two rounds with the model, every proposal checked, and the rules when it fails.
    const weather=app.get(WeatherService),model=app.get(FixtureModel),read=weather.get.bind(weather),tips=model.tips,asks=[]
    const sky=rains=>{weather.get=async q=>{const {source}=await read(q);return {source,days:rains.map((r,i)=>({date:day(4+i),rainProbabilityPct:r,weatherCode:r>=80?65:1,temperatureMinC:16,temperatureMaxC:24})),missingDates:[],freshness:'FRESH',fetchedAt:new Date().toISOString()}}}
    try{
      sky([90,85,10])
      model.tips=async input=>{
        asks.push(input)
        const outside=input.places.find(p=>p.outdoor).alias
        return asks.length===1?{tips:[{day:'d1',kind:'VISIT',place:outside},{day:'d1',kind:'PACK',item:'UMBRELLA'},{day:'d1',kind:'DATE_CHANGE'}]}:basicTips(input)
      }
      const wet=await g.say('Xem thời tiết kỳ lưu trú')
      assert.equal(asks.length,2);assert.equal(asks[1].rejected[0].reason,'OUTDOOR_IN_RAIN');assert.ok(asks[1].accepted.some(k=>k.item==='UMBRELLA'))
      assert.ok(!JSON.stringify(asks).includes(b.id)&&!JSON.stringify(asks).includes(g.id)&&!/Vnd|price/i.test(JSON.stringify(asks)))
      const visits=wet.advice.filter(a=>a.kind==='VISIT'&&a.date<day(6));assert.ok(visits.length)
      for(const v of visits)assert.equal((await db.attraction.findUniqueOrThrow({where:{id:v.place.id}})).outdoor,false)
      assert.ok(wet.advice.some(a=>a.title.includes('ô')));assert.match(wet.summary,/2 ngày dễ mưa/);assert.equal(wet.request.kind,'DATE_CHANGE')
      assert.equal(await db.bookingRequest.count({where:{bookingId:b.id}}),0);assert.equal(await db.usageLedger.count({where:{workflowId:wet.turnId}}),2)
      model.tips=async()=>{throw Error('PROVIDER')}
      const basic=await g.say('Trời có mưa không?');assert.ok(basic.advice.length);assert.ok(basic.warnings.includes('Đang dùng gợi ý cơ bản.'))
      sky([10,5,0]);model.tips=async()=>({tips:[]})
      assert.match((await g.say('Dự báo thế nào?')).summary,/chưa có ngày nào dễ mưa/)
      // Asked outside a booking: one stay is answered at once, several are offered to choose from, never dates to type.
      const inside=g.ctx;g.ctx=await open(g.key)
      assert.match((await g.say('Xem thời tiết kỳ lưu trú')).summary,/^Kỳ ở /)
      const trip=await db.savedTrip.create({data:{id:randomUUID(),ownerId:g.id,turnId:randomUUID(),locationId:before.criteriaSnapshot.locationId,title:'Chuyến đi hè',checkIn:new Date(day(4)),checkOut:new Date(day(6)),plan:{days:[]}}})
      const many=await g.say('Xem thời tiết kỳ lưu trú')
      assert.deepEqual(many.stays.map(s=>s.kind).sort(),['BOOKING','TRIP']);assert.equal(many.proposedPatch,null);assert.deepEqual(errors({$ref:'#/AssistantResponse'},many),[])
      assert.match((await g.say(many.stays.find(s=>s.kind==='TRIP').ask)).summary,/^Lịch trình Chuyến đi hè/)
      assert.match((await g.say(many.stays.find(s=>s.kind==='BOOKING').ask)).summary,/^Kỳ ở /)
      await db.savedTrip.delete({where:{id:trip.id}})
      // Another guest with nothing booked still gets the date question, and never sees these stays.
      const none=await other.say('Xem thời tiết kỳ lưu trú');assert.equal(none.stays,undefined)
      g.ctx=inside
    }finally{weather.get=read;model.tips=tips}
    await db.booking.update({where:{id:b.id},data:{status:'CANCELLED',pendingExpiresAt:null}})
    assert.equal((await call(g.key,path,'POST',{kind:'EXTRA_BED',message:'Thêm giường phụ',turnId:null})).status,409)
  })
})
