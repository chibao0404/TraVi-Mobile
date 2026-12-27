import {cardFit,highlights} from '../../dist/modules/assistant/chat/highlights.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'
import {Identity} from '../../dist/modules/identity/identity.service.js'
import {schemas} from '../../dist/core/contract.js'
import {seedCatalog} from '../../dist/seed/catalog-seed.js'
import {seedDemoPlaces} from '../../dist/seed/demo-places.js'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {valid} from '../../dist/modules/assistant/model/json-schema.js'
import {areaOf,fixtureRoom,mergeWish,readRoom,roomSchema,roomText,withArea,withWords} from '../../dist/modules/assistant/chat/room-reader.js'
import {facilitiesOf,listed} from '../../dist/modules/assistant/chat/facilities.js'
import {fitRooms} from '../../dist/modules/assistant/chat/room-fit.js'

const DAY=86400000,day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()+n*DAY)
const tag=(p,list)=>list.map((name,i)=>({alias:p+(i+1),name}))
const ask=(text,hasResults=false)=>({version:'room-v1',today:'2027-01-02',text,current:{city:'Đà Lạt',checkIn:null,checkOut:null,guests:2},hasResults,
  places:tag('p',['Hồ Xuân Hương','Chợ Đà Lạt','Thác Datanla']),hotels:tag('h',['Dalat Palace Heritage','Golf 1 Hotel']),cities:tag('t',['Đà Lạt','Đà Nẵng','TP. Hồ Chí Minh'])})
const read=(text,has)=>readRoom(ask(text,has)),routes=(text,has=false)=>roomText(ask(text,has),read(text,has),['Phòng Gỗ'])

/** Full contract check: the runtime matcher only covers request bodies. */
function errors(rule,x,at='$'){
  if(rule.$ref)return errors(schemas[rule.$ref.split('/').pop()],x,at)
  if(rule.anyOf)return rule.anyOf.some(r=>!errors(r,x,at).length)?[]:[at+' anyOf']
  if(rule.enum&&!rule.enum.includes(x))return [at+' enum '+x]
  if(rule.type==='array')return !Array.isArray(x)||x.length>(rule.maxItems??Infinity)?[at+' array']:x.flatMap((v,i)=>errors(rule.items,v,at+'['+i+']'))
  if(rule.type==='object')return x===null||typeof x!=='object'?[at]:[...rule.required.filter(k=>!Object.hasOwn(x,k)).map(k=>at+'.'+k+' missing'),
    ...Object.keys(x).flatMap(k=>rule.properties[k]?errors(rule.properties[k],x[k],at+'.'+k):[at+'.'+k+' extra'])]
  const kind=x===null?'null':typeof x,same=rule.type==='integer'?Number.isSafeInteger(x):kind===rule.type
  return same&&(kind!=='string'||x.length<=(rule.maxLength??Infinity))&&(kind!=='number'||x>=(rule.minimum??-Infinity)&&x<=(rule.maximum??Infinity))?[]:[at+' '+kind]
}
test('highlights are the hotel\'s own, name no Wi-Fi and never repeat a reason',()=>{
  const list=['Wifi miễn phí','Giặt là','Nhà hàng','Quầy bar','Bể bơi ngoài trời','Bể bơi vô cực','Spa làm đẹp','Giáp biển']
  assert.deepEqual(highlights(list),['Giáp biển','Bể bơi vô cực','Spa','Quầy bar']);assert.deepEqual(highlights(['Wifi miễn phí','Giặt là']),[])
  const about={stars:4,cover:null,highlights:highlights(list)}
  const fit=cardFit('r',about,['Có bể bơi vô cực','Vừa mức giá bạn hay chọn'])
  assert.deepEqual([fit.reasons,fit.highlights],[['Có bể bơi vô cực'],['Giáp biển','Spa','Quầy bar']])
  assert.deepEqual(cardFit('r',undefined,['Vừa mức giá bạn hay chọn']).reasons,['Vừa mức giá bạn hay chọn'])
})
test('reader turns a message into wishes and leaves other topics alone',()=>{
  const a=read('Khách sạn nào gần Hồ Xuân Hương có bàn làm việc, dưới 1 triệu mỗi đêm?')
  assert.ok(valid(roomSchema,a))
  assert.deepEqual([a.intent,a.near,a.amenities,a.capVnd,a.capPer],['FIND','p1',['desk'],1000000,'NIGHT'])
  assert.deepEqual([read('Tìm phòng dưới 2 triệu có ban công').missing,read('Tìm phòng dưới 2 triệu cả kỳ').capPer],[['ban công'],'STAY'])
  assert.equal(read('Khách sạn có cho hủy miễn phí không?').intent,'CANCEL_POLICY')
  assert.equal(read('Khách sạn nào ở Đà Nẵng?').city,'t2');assert.equal(read('khach san nao o sai gon').city,'t3')
  assert.ok(read('Đặt phòng rẻ nhất cho mình luôn đi').cheapest)
  assert.equal(read('Khách sạn có lễ tân 24h không?').intent,'UNKNOWN')
  for(const [text,has,want] of [['Khách sạn nào gần Hồ Xuân Hương?',false,true],['Khách sạn có cho hủy miễn phí không?',false,true],['Tìm phòng dưới 2 triệu có ban công',false,true],
    ['Đặt phòng rẻ nhất cho mình luôn đi',false,true],['Phòng nào có bồn tắm và bàn làm việc?',false,true],['Rẻ hơn nữa được không?',true,true],['Rẻ hơn nữa được không?',false,false],
    ['Tìm phòng',false,false],['Tìm phòng cho 4 khách, 800k mỗi đêm, có Wi-Fi',false,false],['Phòng Gỗ có bàn làm việc không?',false,false],['Hủy đặt phòng của mình',false,false],
    ['Thời tiết ở khách sạn thế nào?',false,false],['Đặt phòng này',false,false]])assert.equal(routes(text,has),want,text)
  const merged=mergeWish(a,read('Rẻ hơn nữa được không?',true),'Rẻ hơn nữa được không?')
  assert.deepEqual([merged.near,merged.amenities,merged.cheapest,merged.capVnd],['p1',['desk'],true,1000000])
})
test('facilities of the building are read from the guest words and checked against the source list',()=>{
  assert.deepEqual(facilitiesOf('Tìm khách sạn có bể bơi tại Đà Lạt'),['pool']);assert.deepEqual(facilitiesOf('khach san co ho boi va cho dau xe'),['pool','parking'])
  for(const text of ['không cần bể bơi','khách sạn gần Hồ Xuân Hương','phòng view biển','Tìm phòng'])assert.deepEqual(facilitiesOf(text),[],text)
  assert.equal(listed(['Thang máy','Bể bơi trong nhà'],'pool'),'Bể bơi trong nhà');assert.equal(listed(['Thang máy'],'pool'),undefined)
  assert.equal(routes('Tìm khách sạn có bể bơi'),true);assert.equal(routes('Có bể bơi không?',true),true)
  const a=ask('Tìm khách sạn có bể bơi và ban công'),wish=withWords({...readRoom(a),intent:'UNKNOWN',missing:['bể bơi','ban công']},a)
  assert.deepEqual([wish.intent,wish.facilities,wish.missing],['FIND',['pool'],['ban công']])
  const then=ask('rẻ hơn',true);assert.deepEqual(mergeWish(wish,withWords(readRoom(then),then),then.text).facilities,['pool'])
})
test('surroundings are read from the guest words only',()=>{
  const of=x=>{const a=areaOf(x);return [a.nature,a.far]}
  assert.deepEqual(of('mình thích thiên nhiên, xa trung tâm'),[true,true]);assert.deepEqual(of('gần rừng thông'),[true,false])
  assert.deepEqual(of('không quá xa trung tâm'),[false,false]);assert.deepEqual(of('gần trung tâm'),[false,false]);assert.deepEqual(of('ở ngoại ô'),[false,true])
  const first=withArea(readRoom(ask('khách sạn xa trung tâm')),ask('khách sạn xa trung tâm')),then=ask('gần trung tâm hơn',true)
  assert.equal(first.near,null);assert.deepEqual(mergeWish(first,readRoom(then),then.text).area,{nature:false,far:false})
})
test('the message outranks the profile, and the profile outranks price',()=>{
  const card=(id,total,attrs=[],cancel=true)=>({hotelName:id,matched:[],unmatched:[],unknown:[],price:{totalVnd:total,nights:[{},{}]},
    room:{id,hotelId:id,attributes:attrs.map(attribute=>({attribute,value:true})),policy:{cancelConfirmed:cancel}}})
  const taste={cities:new Map(),wants:new Map([['wood_material',1]]),budget:undefined,guests:2,saved:new Set(['c']),booked:new Set()}
  const cards=[card('a',100),card('b',300,['wood_material']),card('c',900,['desk'],false)],spots=new Map([['a',{name:'a',latitude:11.94,longitude:108.44}],['b',{name:'b',latitude:null,longitude:null}]])
  const order=(text,near=null)=>fitRooms(cards,read(text),taste,spots,near).map(x=>x.card.room.id)
  assert.deepEqual(order('Phòng nào hợp?'),['b','c','a'])
  assert.equal(order('Phòng nào có bàn làm việc?')[0],'c')
  assert.deepEqual(order('Đặt phòng rẻ nhất'),['a','b','c'])
  const near=fitRooms(cards,read('Khách sạn nào gần Hồ Xuân Hương?'),taste,spots,{name:'Hồ Xuân Hương',latitude:11.942,longitude:108.441})
  assert.equal(near[0].card.room.id,'a');assert.match(near[0].reasons[0],/^Cách Hồ Xuân Hương khoảng/);assert.match(near[1].misses[0],/Chưa có vị trí/)
})
test('assistant reads the message, adds the profile, then searches',async t=>{
  const url=new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/ie307_sl00_test')
  const db=openDatabase(url.href),app=await createApp(db)
  await app.listen(0,'127.0.0.1')
  t.after(async()=>{await app.close();await db.$disconnect()})
  await seedCatalog(db);await seedDemoPlaces(db,40)
  const users={},guard=app.get(Identity),verify=guard.verify.bind(guard),model=app.get(FixtureModel)
  t.mock.method(guard,'verify',async h=>users[h]??verify(h))
  const root=await app.getUrl()+'/api/v1/',dalat=await db.location.findFirstOrThrow({where:{label:'Đà Lạt'}})
  const call=async(who,path,method='GET',body)=>{
    const r=await fetch(root+path,{method,headers:{'content-type':'application/json','Idempotency-Key':randomUUID(),...(who?{authorization:who}:{})},body:body&&JSON.stringify(body)})
    return {status:r.status,...await r.json()}
  }
  const criteria={sort:'RELEVANCE',locationId:dalat.id,checkIn:day(4),checkOut:day(6),guests:2,budgetTotalVnd:null,mandatory:[],preferences:[]}
  const scope={stayId:null,bookingId:null,roomId:null,imageId:null,imageVersion:null}
  // A new account per scenario, because messages per minute are limited.
  let n=0
  async function guest(change={},kind='REGISTERED'){
    const key='u'+n++,row=await db.appUser.create({data:{id:randomUUID(),firebaseUid:randomUUID(),kind}})
    users[key]={...row,expiresAt:Date.now()+3600000}
    const made=await call(key,'contexts','POST',{scope,criteria:{...criteria,...change}})
    assert.equal(made.status,201,JSON.stringify(made))
    const g={key,id:row.id,ctx:made.data}
    g.say=async(text,wait=true)=>{
      const turnId=randomUUID(),sent=await call(key,'assistant/turns','POST',{turnId,contextId:g.ctx.id,contextRevision:g.ctx.revision,text,inputSource:'TEXT',analysisId:null,resultSetId:null})
      assert.equal(sent.status,202,JSON.stringify(sent))
      if(!wait)return turnId
      for(let i=0;i<200;i++){const {data}=await call(key,'assistant/turns/'+turnId);if(data.state!=='PROCESSING')return data;await new Promise(r=>setTimeout(r,25))}
      throw Error('timeout')
    }
    return g
  }
  const ok=row=>{assert.equal(row.state,'COMPLETED',row.errorCode);assert.deepEqual(errors({$ref:'#/AssistantResponse'},row.response),[]);return row.response}
  const names=r=>r.roomCards.map(x=>x.hotelName)
  await t.test('near a place, follow-ups keep it, and the answer says what it cannot check',async()=>{
    const g=await guest(),near=ok(await g.say('Khách sạn nào gần Hồ Xuân Hương?'))
    assert.match(near.summary,/gần Hồ Xuân Hương/);assert.match(near.summary,/Mới đo được khoảng cách/)
    const km=near.fit.map(f=>Number([...f.reasons,...f.misses].find(x=>x.startsWith('Cách'))?.match(/khoảng ([\d,]+)/)[1].replace(',','.')))
    assert.deepEqual(km,[...km].sort((a,b)=>a-b))
    assert.deepEqual(near.actions.map(a=>a.type).slice(0,2),['OPEN_ROOM','REVIEW_QUOTE'])
    const cheaper=ok(await g.say('Rẻ hơn nữa được không?'))
    assert.match(cheaper.summary,/gần Hồ Xuân Hương, giá thấp nhất trước/)
    // Paid hotels stand first, so the lowest price is looked for in everything the guest saw.
    const seen=r=>[...(r.sponsored??[]).map(x=>x.card),...r.roomCards]
    const cheapest=seen(cheaper).sort((a,b)=>a.price.totalVnd-b.price.totalVnd)[0],lowest=seen(near).some(x=>x.room.id===cheapest.room.id)
    assert.equal(/đã là giá thấp nhất/.test(cheaper.summary),lowest)
    const more=ok(await g.say('Còn khách sạn khác không?'))
    assert.ok(!seen(more).some(x=>seen(cheaper).some(y=>y.room.id===x.room.id)))
    assert.equal(await db.booking.count(),0);assert.equal(await db.quote.count(),0)
  })
  await t.test('close to nature and far from the centre are measured, never called missing data',async()=>{
    const g=await guest(),r=ok(await g.say('Khách sạn Đà Lạt gần thiên nhiên, xa trung tâm'))
    assert.match(r.summary,/^Mình tìm theo: gần thiên nhiên, xa trung tâm\./);assert.doesNotMatch(r.summary,/chưa có dữ liệu/)
    const notes=r.fit.map(f=>[...f.reasons,...f.misses].join('|'))
    assert.match(notes[0],/Cách (?!trung tâm).+ khoảng [\d,]+ km/);assert.match(notes[0],/Cách trung tâm khoảng/)
    // A model that calls it missing, or answers with the centre, changes nothing.
    const before=model.room;model.room=async()=>({...read('Tìm khách sạn'),near:'c0',missing:['thiên nhiên','xa trung tâm']})
    try{const m=ok(await (await guest()).say('mình thích thiên nhiên, xa trung tâm, tìm khách sạn'));assert.doesNotMatch(m.summary,/chưa có dữ liệu|gần trung tâm/);assert.match(m.summary,/xa trung tâm/)}
    finally{model.room=before}
  })
  await t.test('unsupported wishes, cancellation and cheapest use catalog facts',async()=>{
    const g=await guest(),odd=ok(await g.say('Tìm phòng dưới 2 triệu có ban công'))
    assert.match(odd.summary,/chưa có dữ liệu về ban công/);assert.ok(odd.roomCards.length)
    assert.ok(odd.roomCards.every(x=>x.price.totalVnd/x.price.nights.length<=2000000));assert.equal(odd.proposedPatch,null)
    const h=await guest(),cancel=ok(await h.say('Khách sạn có cho hủy miễn phí không?'))
    assert.match(cancel.summary,/hủy trước ngày nhận phòng/);assert.match(cancel.summary,/chưa ghi phí hủy/);assert.ok(!/miễn phí/.test(cancel.summary))
    const k=await guest(),low=ok(await k.say('Đặt phòng rẻ nhất cho mình luôn đi'))
    const all=(await call(k.key,'contexts/'+k.ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data.items
    assert.equal(low.roomCards[0].price.totalVnd,Math.min(...all.map(x=>x.price.totalVnd)))
    assert.match(low.summary,/Phòng chưa được giữ/);assert.equal(await db.booking.count(),0)
    const lost=ok(await k.say('Khách sạn có lễ tân 24h không?'))
    assert.deepEqual([lost.status,lost.roomCards],['NEEDS_INPUT',[]])
  })
  await t.test('a wish for a pool shows only hotels that list one, and says so when none does',async()=>{
    const text='Tìm khách sạn có bể bơi tại Đà Lạt',none=ok(await (await guest()).say(text))
    assert.match(none.summary,/Chưa có phòng đáp ứng đủ/);assert.doesNotMatch(none.summary,/chưa có dữ liệu/);assert.ok(none.fit.every(f=>f.misses.includes('Chưa xác nhận có bể bơi')))
    const {hotelId}=await db.roomType.findFirstOrThrow({where:{id:none.roomCards.at(-1).room.id}})
    await db.hotel.update({where:{id:hotelId},data:{facilities:['Thang máy','Bể bơi trong nhà'],stars:4}})
    const g=await guest(),r=ok(await g.say(text))
    assert.match(r.summary,/có bể bơi\. Có 1 khách sạn đáp ứng/);assert.deepEqual([...new Set(r.roomCards.map(x=>x.room.hotelId))],[hotelId])
    assert.ok(r.fit[0].reasons.includes('Có bể bơi trong nhà'));assert.equal(r.fit[0].stars,4)
    // A follow-up keeps the pool. A model that calls it missing changes nothing.
    assert.deepEqual([...new Set(ok(await g.say('Rẻ hơn nữa được không?')).roomCards.map(x=>x.room.hotelId))],[hotelId])
    const before=model.room;model.room=async()=>({...read('Tìm khách sạn'),missing:['bể bơi']})
    try{const m=ok(await (await guest()).say(text));assert.equal(m.roomCards[0].room.hotelId,hotelId);assert.doesNotMatch(m.summary,/chưa có dữ liệu/)}finally{model.room=before}
    await db.hotel.update({where:{id:hotelId},data:{facilities:[],stars:null}})
  })
  await t.test('own history changes the order and is explained, other guests are not affected',async()=>{
    const g=await guest(),plain=await guest(),text='Khách sạn nào phù hợp với mình?',first=ok(await plain.say(text))
    const target=(await call(g.key,'contexts/'+g.ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data.items.at(-1).room
    const wood=await db.roomAttribute.findFirstOrThrow({where:{attribute:'wood_material',value:true}})
    await db.resultSet.create({data:{id:randomUUID(),ownerId:g.id,expiresAt:new Date(Date.now()+60000),criteria:{...criteria,mandatory:['wood_material']},fingerprint:'x',contextRevision:1,roomIds:[target.id]}})
    assert.ok(wood)
    const own=ok(await g.say(text))
    assert.ok(own.fit[0].reasons.some(x=>/chất liệu gỗ như bạn hay tìm/.test(x)),JSON.stringify(own.fit))
    assert.ok(!first.fit.some(f=>f.reasons.some(x=>/bạn hay|đã lưu/.test(x))))
    // The message still wins over the profile.
    const desk=ok(await g.say('Phòng nào có bàn làm việc?'))
    assert.ok(desk.fit[0].reasons.includes('Có bàn làm việc'))
  })
  await t.test('distance to the centre is computed, sorted with unknown last, and used by the chat',async()=>{
    const g=await guest({sort:'DISTANCE_ASC'})
    const {items}=(await call(g.key,'contexts/'+g.ctx.id+'/search','POST',{expectedRevision:1,limit:20,cursor:null})).data
    const far=items.map(x=>x.distanceToCenterKm),known=far.filter(x=>x!==null)
    assert.ok(known.length>=5&&known.length<far.length)
    assert.deepEqual(far,[...[...known].sort((a,b)=>a-b),...far.filter(x=>x===null)])
    assert.deepEqual(errors({$ref:'#/RoomCard'},items[0]),[])
    const hotel=(await call(g.key,'hotels/'+items[0].room.hotelId)).data
    assert.deepEqual([hotel.centerName,hotel.distanceToCenterKm],['Chợ Đà Lạt',far[0]]);assert.deepEqual(errors({$ref:'#/Hotel'},hotel),[])
    assert.deepEqual(errors({$ref:'#/Location'},(await call(g.key,'locations')).data.items[0]),[])
    // Moving the hotel changes the answer at once, because no distance is stored.
    await db.hotel.update({where:{id:items[0].room.hotelId},data:{latitude:12.05,longitude:108.44}})
    assert.ok((await call(g.key,'hotels/'+items[0].room.hotelId)).data.distanceToCenterKm>10)
    await db.hotel.update({where:{id:items[0].room.hotelId},data:{latitude:null,longitude:null}})
    assert.equal((await call(g.key,'hotels/'+items[0].room.hotelId)).data.distanceToCenterKm,null)
    const city=await db.location.findFirstOrThrow({where:{label:'TP. Hồ Chí Minh'}}),h=await guest({locationId:city.id})
    const near=ok(await h.say('Khách sạn nào gần trung tâm nhất?'))
    assert.match(near.summary,/gần trung tâm TP\. Hồ Chí Minh \(Chợ Bến Thành\)/)
    assert.equal(near.roomCards[0].hotelName,'Rex Hotel Saigon')
  })
  await t.test('a new city or dates change the search without a confirm step',async()=>{
    const g=await guest(),text='Khách sạn nào ở Đà Nẵng cho 3 người?',asked=ok(await g.say(text)),p=asked.proposedPatch
    const city=await db.location.findFirstOrThrow({where:{label:'Đà Nẵng'}})
    assert.equal(p.requiresConfirmation,false)
    assert.deepEqual([p.criteria.locationId,p.criteria.guests,asked.actions[0].type,asked.roomCards],[city.id,3,'ASK_ASSISTANT',[]])
    assert.equal((await db.searchContext.findUniqueOrThrow({where:{id:g.ctx.id}})).revision,1)
    const saved=await call(g.key,'contexts/'+g.ctx.id,'PATCH',{expectedRevision:1,criteria:p.criteria,scope,source:'CHAT_CONFIRMED',proposalId:p.proposalId})
    assert.equal(saved.status,200,JSON.stringify(saved.error));g.ctx=saved.data
    const found=ok(await g.say(text)),hotels=await db.hotel.findMany({where:{locationId:city.id}})
    assert.ok(found.roomCards.length&&names(found).every(n=>hotels.some(h=>h.name===n)))
    const undated=await guest({checkIn:null,checkOut:null}),moved=ok(await undated.say('Tìm phòng ở Đà Nẵng')).proposedPatch
    assert.deepEqual([moved.criteria.locationId,moved.criteria.checkIn,moved.requiresConfirmation],[p.criteria.locationId,null,false])
    // The app sends the same words again after moving the search. They must not fall back to the Đà Lạt only rules.
    const again=ok(await g.say('Tìm phòng ở Đà Nẵng cho 3 người'))
    assert.ok(!/chỉ hỗ trợ/.test(again.summary)&&!again.proposedPatch&&again.roomCards.length,again.summary)
  })
  await t.test('a number of rooms finds combos in one hotel, and the first one can be quoted',async()=>{
    const g=await guest(),text='Tìm 2 phòng cho 4 người'
    const asked=ok(await g.say(text));assert.deepEqual([asked.proposedPatch.criteria.rooms,asked.proposedPatch.criteria.guests,asked.proposedPatch.requiresConfirmation],[2,4,false])
    const changed=await call(g.key,'contexts/'+g.ctx.id,'PATCH',{expectedRevision:g.ctx.revision,criteria:asked.proposedPatch.criteria,scope,source:'CHAT_CONFIRMED',proposalId:asked.proposedPatch.proposalId})
    assert.equal(changed.status,200,JSON.stringify(changed));g.ctx=changed.data
    const found=ok(await g.say(text));assert.ok(found.roomCards.length,found.summary);assert.ok(found.roomCards.every(x=>x.combo.roomCount===2&&x.combo.guests===4&&x.price.totalVnd===x.combo.totalVnd))
    const [{combo,room}]=found.roomCards,rooms=combo.rooms.map(r=>({roomId:r.room.id,quantity:r.quantity}))
    const q=await call(g.key,'quotes','POST',{contextId:g.ctx.id,contextRevision:g.ctx.revision,roomId:room.id,stayId:null,expectedStayRevision:null,rooms})
    assert.equal(q.data?.price.totalVnd,combo.totalVnd,JSON.stringify(q))
    // Without a number, a group too big for one room still gets a combo instead of an empty answer.
    const many=await guest({guests:9}),big=ok(await many.say('Khách sạn nào gần Hồ Xuân Hương?'));assert.ok(big.roomCards.length&&big.roomCards.every(x=>x.combo.roomCount>1),big.summary)
  })
  await t.test('a wrong, failing or lying model cannot reach the guest, and it never sees the profile',async()=>{
    const wish=read('Khách sạn nào gần Hồ Xuân Hương?'),seen=[]
    for(const [name,port] of Object.entries({broken:async()=>({hello:1}),down:async()=>{throw Error('503')},
      lying:async()=>({...wish,near:'p99',hotels:['h99'],guests:9,capVnd:5,missing:['đã giảm giá 90%']})})){
      model.room=async(input,signal)=>{seen.push(JSON.stringify(input));return port(input,signal)}
      const r=ok(await (await guest()).say('Khách sạn nào gần Hồ Xuân Hương?'))
      assert.ok(r.roomCards.length&&!r.proposedPatch&&!/90%/.test(r.summary),name);assert.equal(r.warnings.length,name==='lying'?0:1,name)
    }
    for(const w of seen){assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}|₫|totalVnd|tài trợ|campaign|saved|wants/i.test(w));assert.ok(Buffer.byteLength(w)<4096,String(Buffer.byteLength(w)))}
    model.room=fixtureRoom
  })
  await t.test('a paid hotel must meet the message, and server notes stay on the server',async()=>{
    const g=await guest(),r=await g.say('Tìm phòng dưới 900k mỗi đêm có giường đôi'),v=ok(r)
    assert.ok((v.sponsored??[]).every(({card})=>card.price.totalVnd/card.price.nights.length<=900000))
    assert.ok(!('finder' in v));assert.ok(!('finder' in (await call(g.key,'contexts/'+g.ctx.id+'/turns')).data.items[0].response))
  })
})
