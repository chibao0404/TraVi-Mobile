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
import {blankReading,complete} from '../../dist/modules/assistant/chat/reading.js'
import {FixtureModel} from '../../dist/modules/assistant/model/model-gateway.js'
import {valid} from '../../dist/modules/assistant/model/json-schema.js'
import {earlier,meant} from '../../dist/modules/assistant/chat/history.js'
import {pointsAt} from '../../dist/modules/assistant/chat/about-chat.js'
import {noHotelsAt,unlistedPlace} from '../../dist/modules/assistant/chat/elsewhere.js'
import {canonical} from '../../dist/modules/assistant/intent/language.js'
import {stayOf} from '../../dist/modules/assistant/chat/trip-reader.js'
import {afterAll,familyOf,freePrice,guestsBy,namedDay,perRoom,priceRange,talksDate,wantsBest} from '../../dist/modules/assistant/chat/stay-words.js'
import {districtIn,goesTo,nearWords} from '../../dist/modules/assistant/chat/city-words.js'
import {serviceOf} from '../../dist/modules/assistant/chat/service-chat.js'
import {seaIn,seaOf,wantsSea} from '../../dist/modules/assistant/chat/sea-view.js'
import {bandOf,outside} from '../../dist/modules/assistant/chat/distance-wish.js'
import {freeText,amenityText,areaOf,fixtureRoom,mergeWish,moreText,readRoom,roomSchema,roomText,starsOf,withArea,withWords} from '../../dist/modules/assistant/chat/room-reader.js'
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
test('a star class is read as asked, and kept for the next question',()=>{
  assert.deepEqual(['khách sạn 5 sao','tìm chỗ từ 4 sao','khach san 3 sao tro len','vì sao đắt','không sao'].map(starsOf),[{min:5,exact:true},{min:4,exact:false},{min:3,exact:false},undefined,undefined])
  const text='Chỉ lấy khách sạn 5 sao có spa',wish=withWords({...read(text),missing:['5 sao']},ask(text))
  assert.deepEqual([wish.stars,wish.missing,wish.facilities],[{min:5,exact:true},[],['spa']]);assert.equal(routes(text),true)
  assert.deepEqual(mergeWish(wish,read('Rẻ hơn nữa được không?',true),'Rẻ hơn nữa được không?').stars,{min:5,exact:true})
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
test('"thêm" asks for the next hotels, and a longer wish does not',()=>{
  for(const text of ['thêm','Thêm nữa đi','khách sạn khác','xem thêm khách sạn','còn khách sạn nào khác không?','cho mình thêm vài khách sạn nữa','tiếp theo','them ks khac','còn nữa không'])assert.ok(moreText(text),text)
  for(const text of ['thêm phòng','thêm 1 phòng','thêm chùa Linh Phước','có gì khác nhau','khách sạn khác có bể bơi','rẻ hơn','còn phòng không','2 khách'])assert.ok(!moreText(text),text)
  assert.equal(routes('thêm',true),true);assert.equal(routes('thêm'),false)
  // The words decide, whatever a model answered.
  const then=ask('thêm',true),wish=withWords({...readRoom(then),intent:'UNKNOWN',another:false,missing:['thêm']},then)
  assert.deepEqual([wish.intent,wish.another,wish.missing],['FIND',true,[]])
})
test('a distance in kilometres is read, measured from the right place and kept in a follow-up',()=>{
  for(const [text,min,max] of [['Nếu cách trung tâm khoảng 3-4km thì sao?',3,4],['từ 3 đến 4,5 km',3,4.5],['dưới 2 cây số',null,2],['cách 500m',null,.5],['xa hơn 5km',5,null],['tầm 3 km thôi',2,4],['từ 5km trở lên',5,null],['5km trở lại',null,5]])assert.deepEqual(bandOf(text),{min,max},text)
  for(const text of ['2 phòng 3 triệu','4 người 3 đêm','15/1 đến 17/1'])assert.equal(bandOf(text),undefined,text)
  assert.deepEqual([outside({min:3,max:4},2),outside({min:3,max:4},3.5),outside({min:3,max:4},6)],[1,0,2])
  const of=(text,has=true)=>{const a=ask(text,has);return withWords({...readRoom(a),intent:'UNKNOWN',near:null},a)},text='Nếu cách trung tâm khoảng 3-4km thì sao?',wish=of(text)
  assert.deepEqual([wish.intent,wish.near,wish.band],['FIND','c0',{min:3,max:4}]);assert.equal(routes(text,true),true)
  assert.deepEqual(mergeWish(wish,of('rẻ hơn'),'rẻ hơn').band,{min:3,max:4});assert.deepEqual(mergeWish(wish,of('dưới 2km'),'dưới 2km').band,{min:null,max:2})
  const sea=of('cách biển 500m');assert.equal(sea.band,undefined);assert.deepEqual(sea.missing,['khoảng cách tới nơi bạn nêu'])
})
test('earlier messages help to read a new one but add no wish of their own',()=>{
  const history=[{guest:'tìm phòng gần hồ',travi:'Đã gợi ý: 1. Golden Sun Hotel; 2. MerPerle Hotel'}]
  for(const text of ['khách sạn đó có hồ bơi không','khách sạn thứ hai còn phòng không','như lúc nãy','merperle còn phòng không'])assert.equal(meant(text,history,'MerPerle Hotel'),true,text)
  assert.equal(meant('tìm phòng có spa',history,'MerPerle Hotel'),false);assert.equal(meant('tìm phòng có spa',undefined,'MerPerle Hotel'),true)
})
test('a question about one suggested hotel is told apart from a new search',()=>{
  for(const [text,at] of [['khách sạn thứ hai có bể bơi không?',1],['còn cái đầu tiên thì sao?',0],['chỗ số 3 cách trung tâm bao xa',2],['khách sạn cuối cùng mấy sao','last'],['khách sạn đó có spa không?','that'],['chỗ này có bãi đậu xe không','that'],
    ['khách sạn có chỗ đậu xe không',null],['tìm chỗ khác có bàn làm việc',null],['các khách sạn đó cái nào có bể bơi?',null],['đặt khách sạn thứ hai',1],['chốt cái đầu tiên',0],['đặt khách sạn này luôn','that'],['đừng đặt khách sạn thứ hai',null],['khách sạn thứ mười có gì?',9],['phòng 2 người có bàn làm việc không',null],['cuối tuần này có phòng không',null]])assert.equal(pointsAt(text),at,text)
})
test('dates, people and prices in everyday words are read by the server',()=>{
  const day=t=>namedDay(t,'2026-12-27')
  assert.deepEqual(['tối nay','ngày mai','mùng 1 tết','mùng 3 tết','giao thừa','tết dương lịch','noel'].map(day),['2026-12-27','2026-12-28','2027-02-06','2027-02-08','2027-02-05','2027-01-01','2027-12-24'])
  assert.equal(day('tìm phòng có hồ bơi'),null)
  for(const t of ['tìm phòng tháng 2','ngày 31/2','dời sang tuần sau nữa','đổi ngày'])assert.ok(talksDate(t),t)
  for(const t of ['tìm phòng 2 đêm','khách sạn thứ hai','gần trung tâm'])assert.ok(!talksDate(t),t)
  for(const [t,n] of [['2 người lớn và 2 trẻ em',4],['2 vợ chồng với bé 3 tuổi',3],['gia đình mình gồm 2 vợ chồng, 2 bé 5 tuổi và 8 tuổi với ông bà nội, có thang máy cho ông bà',6],['mình đi một mình thôi',1],['mình đi với ba mẹ',3],['cho 4 người',null],['phòng cho bé',null],['tìm phòng',null]])assert.equal(familyOf(t),n,t)
  assert.deepEqual(['mỗi phòng 2 người','2 người 1 phòng','4 người 2 phòng'].map(perRoom),[2,2,null])
  assert.deepEqual(['thêm 2 người nữa','bớt 1 người','2 người'].map(guestsBy),[2,-1,null])
  assert.deepEqual(priceRange('tầm 500k đến 1 triệu'),{floor:500000,cap:1000000});assert.deepEqual(priceRange('1-2 triệu'),{floor:1000000,cap:2000000});assert.deepEqual(priceRange('trên 1tr5'),{floor:1500000,cap:null})
  for(const t of ['dưới 2 triệu','10-12/1','từ 10 đến 12/1','hơn 2 người'])assert.equal(priceRange(t),null,t)
  assert.ok(freePrice('tiền không thành vấn đề')&&wantsBest('cho phòng xịn nhất'));assert.ok(!wantsBest('phòng rẻ nhất')&&!freePrice('giá không quá 2 triệu'))
  assert.equal(afterAll('a thoi doi sang hue'),'doi sang hue');assert.equal(afterAll('thoi khong doi'),'thoi khong doi')
})
test('without a model, exact city and place names are still read',()=>{
  const cities=['Nha Trang','Phan Thiết - Mũi Né','Cần Thơ','Huế','TP. Hồ Chí Minh']
  for(const [t,c] of [['khách sạn ở Mũi Né',1],['đổi sang Huế',3],['khách sạn ở Sài Gòn',4]])assert.equal(goesTo(t,cities),cities[c],t)
  for(const t of ['khách sạn cần chỗ đậu xe','Ciao Sài Gòn còn phòng không','khách sạn có hồ bơi'])assert.equal(goesTo(t,cities),undefined,t)
  for(const [t,n] of [['gần sân bay Tân Sơn Nhất','sân bay Tân Sơn Nhất'],['khách sạn gần chợ Bến Thành giá rẻ','chợ Bến Thành'],['gan cho da lat ngay 12/1','cho da lat'],['tìm khách sạn không ở gần chợ',undefined],['gần đây',undefined],['gần biển',undefined],['gần trung tâm nhất',undefined],['tìm phòng',undefined]])assert.equal(nearWords(t),n,t)
  assert.equal(districtIn('khách sạn ở quận 1'),'quận 1');assert.equal(districtIn('quán ăn ngon'),undefined)
})
test('questions about the service are told apart from a search',()=>{
  for(const [t,topic] of [['cảm ơn bạn','THANKS'],['ok','ACK'],['👍','ACK'],['bạn làm được gì?','HELP'],['chưa biết đi đâu','WHERE'],['phòng ở theo giờ','HOURLY'],['mấy giờ nhận phòng?','TIMES'],['có mã giảm giá không?','CODE'],['hôm nay có khuyến mãi gì không?','SALE'],['thanh toán như thế nào?','PAY'],
    ['hoàn tiền mất bao lâu?','REFUND'],['giữ phòng giúp mình đến tối nhé','HOLD'],['mình đã đặt những phòng nào rồi?','ORDERS'],['số điện thoại khách sạn là gì?','CONTACT'],['nên chọn cái nào?','CHOOSE'],['số mình là 0901234567','PHONE_GIVEN'],['thôi khỏi','STOP'],['không cần nữa','STOP'],['bạn trả lời sai rồi','SORRY'],['đặt vé máy bay đi Đà Lạt','TICKET'],['tìm khách sạn ở Đà Lạt và xem thời tiết luôn','BOTH']])assert.equal(serviceOf(t),topic,t)
  for(const t of ['không cần bể bơi nữa','tìm khách sạn có bể bơi','ok tìm ở Huế','có hủy miễn phí không?','khách sạn nào rẻ nhất','dưới 100.000.000 đồng','đừng giữ phòng','phòng 2 người'])assert.equal(serviceOf(t),null,t)
})
test('a wish can be taken back',()=>{
  const old={...read('tìm phòng có bàn làm việc'),facilities:['pool','spa']}
  for(const text of ['không cần bể bơi nữa','bỏ điều kiện hồ bơi','không có bể bơi cũng được'])assert.deepEqual(mergeWish(old,withWords(read(text,true),ask(text,true)),text).facilities,['spa'],text)
  assert.deepEqual(mergeWish(old,read('không cần bàn làm việc'),'không cần bàn làm việc').amenities,[]);assert.deepEqual(mergeWish(old,read('gần hồ'),'gần hồ').facilities,['pool','spa'])
  assert.equal(routes('không cần bể bơi nữa',true),true)
})
test('two days of one month are both read',()=>{
  const at=t=>{const {checkIn,checkOut}=stayOf(canonical(t),'2026-12-27');return [checkIn,checkOut]}
  for(const t of ['ngày 10-12/1','10–12/1','từ 10 đến 12/1','ngày 10 đến ngày 12/1','10 tới 12 tháng 1','10-12 tháng 1','10/1-12/1','10-12/1/2027'])assert.deepEqual(at(t),['2027-01-10','2027-01-12'],t)
  assert.deepEqual(at('30-2/1'),['2026-12-30','2027-01-02']);assert.deepEqual(at('ngày 12/1'),['2027-01-12',null])
})
test('a place without hotels is recognised, and nothing else is suggested',()=>{
  const names=['Vũng Tàu','Đà Lạt']
  assert.equal(unlistedPlace('khách sạn ở Hồ Tràm view biển',names),'Hồ Tràm');assert.equal(unlistedPlace('khach san ho tram',names),'Hồ Tràm')
  for(const t of ['khách sạn ở Vũng Tàu','khách sạn gần hồ','khách sạn trạm dừng'])assert.equal(unlistedPlace(t,names),undefined,t)
  assert.equal(unlistedPlace('ở Hồ Tràm',[...names,'Hồ Tràm']),undefined)
  assert.equal(noHotelsAt('Hồ Tràm'),'TraVi chưa có khách sạn ở Hồ Tràm. Bạn muốn tìm ở nơi nào khác không?')
})
test('a sea view is taken from the name of the room only',()=>{
  for(const [name,view] of [['Deluxe Sea View','full'],['Family Seaview','full'],['Premium Oceanview','full'],['Double View Biển','full'],['Phòng 1 giường đôi hướng biển Deluxe','full'],['Executive Suite Oceanfront','full'],['Deluxe Partial Ocean View','partial'],
    ['Deluxe Ocean',null],['Deluxe Golden Bay King/Twin',null],['Triple City View',null],['Phòng Gỗ',null]])assert.equal(seaIn(name),view,name)
  const one=name=>({room:{name}});assert.equal(seaOf({...one('Sea View'),combo:{rooms:[one('Sea View'),one('City View')]}}),null);assert.equal(seaOf({...one('Sea View'),combo:{rooms:[one('Sea View'),one('Partial Sea View')]}}),'partial')
  for(const text of ['phòng view biển','khách sạn hướng biển','phòng nhìn ra biển','phong sea view'])assert.ok(wantsSea(text)&&routes(text),text)
  for(const text of ['khách sạn gần biển','phòng view hồ','không cần view biển nữa'])assert.ok(!wantsSea(text),text)
  const text='tìm phòng view biển có ban công',wish=withWords({...read(text),missing:['view biển','ban công']},ask(text));assert.deepEqual([wish.sea,wish.missing],[true,['ban công']])
  assert.equal(mergeWish(wish,read('rẻ hơn',true),'rẻ hơn').sea,true);assert.equal(mergeWish(wish,read('không cần view biển nữa',true),'không cần view biển nữa').sea,undefined)
})
test('a wish for an amenity searches rooms, with or without the word find',()=>{
  for(const text of ['Ưu tiên phòng có bàn làm việc','có cái nào có bàn làm việc không?','là có cái nào có bàn làm việc? tiêu chí ở đâu bạn tìm ra?']){
    assert.equal(amenityText(text),true,text);assert.equal(freeText(ask(text,false),[]),true,text);assert.deepEqual(readRoom(ask(text,false)).amenities,['desk'],text)}
  assert.equal(freeText(ask('phòng này có bàn làm việc không',false),[]),false);assert.equal(amenityText('chính sách hủy thế nào'),false)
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
  await t.test('the model reads the conversation so far, and a question about one suggested hotel is answered about that hotel',async()=>{
    const g=await guest(),asks=[];model.room=async input=>{asks.push(structuredClone(input));return fixtureRoom(input)}
    const list=ok(await g.say('Khách sạn nào gần Hồ Xuân Hương?')),names=[...(list.sponsored??[]).map(x=>x.card),...list.roomCards].map(x=>x.hotelName)
    assert.equal(asks[0].history,undefined);assert.ok(names.length>1)
    const one=ok(await g.say('khách sạn thứ hai có spa không?'))
    assert.equal(asks.length,1);assert.ok(one.summary.includes(names[1]),one.summary);assert.equal(one.about,undefined);assert.deepEqual(one.roomCards.map(x=>x.hotelName),[names[1]])
    const other=ok(await g.say('còn cái đầu tiên thì sao?'));assert.ok(other.summary.includes(names[0])&&/spa/.test(other.summary),other.summary)
    const next=ok(await g.say('tìm khách sạn có bàn làm việc'));assert.ok(/gần Hồ Xuân Hương/.test(next.summary),next.summary)
    assert.deepEqual(asks[1].history.map(x=>x.guest),['Khách sạn nào gần Hồ Xuân Hương?','khách sạn thứ hai có spa không?','còn cái đầu tiên thì sao?'])
    assert.ok(asks[1].history[0].travi.includes(names[1]))
    // Another guest's words, prices, ids and who pays never reach the model.
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}|₫|tài trợ|campaign/i.test(JSON.stringify(asks[1].history)))
    const h=await guest();await h.say('Khách sạn nào gần Hồ Xuân Hương?');assert.equal(asks.at(-1).history,undefined)
    const row={id:randomUUID(),ownerId:g.id,contextId:g.ctx.id};for(const big of [9000,11900])assert.ok(JSON.stringify(await earlier(db,row,{x:'a'.repeat(big)})).length<12000-big+50)
    model.room=fixtureRoom
  })
  await t.test('a place without hotels is said so, and the next message keeps the dates and guests',async()=>{
    const text='mình muốn tìm khách sạn ở Hồ Tràm, view biển cho 3 khách vào ngày 10-12/1'
    // The live model answered like this: the place under "near", by name.
    const stray=async input=>/Hồ Tràm/.test(input.text)?{...await fixtureRoom(input),elsewhere:null,near:'Hồ Tràm'}:fixtureRoom(input)
    for(const port of [fixtureRoom,stray]){
      model.room=port
      const g=await guest(),r=ok(await g.say(text))
      assert.match(r.summary,/chưa có khách sạn ở Hồ Tràm/);assert.equal(r.status,'NEEDS_INPUT');assert.ok(!r.proposedPatch&&!r.roomCards.length&&!r.warnings.length);assert.equal(r.held,undefined)
      const next=ok(await g.say('tìm ở Đà Lạt')),patch=next.proposedPatch.criteria
      assert.equal(patch.guests,3);assert.match(patch.checkIn,/-01-10$/);assert.match(patch.checkOut,/-01-12$/)
    }
    model.room=fixtureRoom
  })
  await t.test('no room with a sea view is an answer, not a reason to offer other rooms',async()=>{
    const g=await guest(),r=ok(await g.say('Tìm phòng view biển'))
    assert.match(r.summary,/Không có phòng nào còn trống ở Đà Lạt .*ghi hướng biển/);assert.deepEqual([r.roomCards.length,r.sponsored?.length??0,r.status],[0,0,'NEEDS_INPUT'])
    assert.ok(ok(await g.say('không cần view biển nữa')).roomCards.length)
  })
  await t.test('settling on a hotel opens its quote and books nothing; earlier wishes survive a change of guests',async()=>{
    const g=await guest();ok(await g.say('Tìm khách sạn có bể bơi'))
    assert.match(ok(await g.say('mấy giờ nhận phòng?')).summary,/nhận phòng từ \d\d:\d\d/)
    const list=ok(await g.say('rẻ hơn'));assert.match(list.summary,/có bể bơi/)
    const picked=ok(await g.say('đặt cái đầu tiên cho mình'));assert.equal(picked.roomCards.length,1);assert.match(picked.summary,/Bấm "Đặt ngay"/);assert.ok(picked.actions.some(a=>a.type==='REVIEW_QUOTE'))
    assert.equal(ok(await g.say('tìm phòng ngày 31/2')).status,'NEEDS_INPUT')
  })
  await t.test('with a model the structure decides, not the words',async()=>{
    const g=await guest(),say=async(text,filled)=>{model.read=async()=>complete(blankReading,filled);return ok(await g.say(text))}
    // The words match none of the local rules. Only the structure says what they mean.
    const code=await say('zzz một',{question_valid:false,invalid_reason:'CODING'})
    assert.deepEqual([code.status,code.invalid.reason,code.invalid.title,code.roomCards.length],['REFUSED','CODING','Yêu cầu lập trình',0])
    const mail=await say('a@b.com',{intent:'SEARCH'});assert.equal(mail.invalid.reason,'PERSONAL_DATA')
    const pool=await say('zzz hai',{intent:'SEARCH',wants:{facilities:['pool']}})
    assert.ok(pool.roomCards.length&&/có bể bơi/.test(pool.summary),pool.summary)
    const about=await say('zzz ba',{intent:'ABOUT',picks:[1],asks:['ADDRESS']});assert.match(about.summary,/ ở /);assert.equal(about.roomCards.length,1)
    const hello=await say('zzz bốn',{intent:'SERVICE',service_topic:'PAY'});assert.match(hello.summary,/chưa thu tiền/)
    const moved=await say('zzz năm',{intent:'SEARCH',guests:{change:1}});assert.equal(moved.proposedPatch.criteria.guests,3)
    // A structure that does not fit is not used. The local reader answers instead.
    model.read=async()=>({...blankReading,intent:'BOOK_NOW'})
    assert.ok(ok(await (await guest()).say('Khách sạn nào gần Hồ Xuân Hương?')).roomCards.length)
    model.read=undefined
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
  await t.test('star class filters, shown rooms can be compared, and a group over the limit is told so',async()=>{
    const ids=(await db.hotel.findMany({where:{locationId:dalat.id,roomType:{some:{active:true}}},select:{id:true,stars:true},orderBy:{id:'asc'}}))
    await db.hotel.updateMany({where:{id:{in:ids.slice(0,Math.ceil(ids.length/2)).map(x=>x.id)}},data:{stars:5}})
    const five=new Set((await db.hotel.findMany({where:{stars:5},select:{id:true}})).map(x=>x.id)),g=await guest(),r=ok(await g.say('Tìm khách sạn 5 sao'))
    assert.ok(r.roomCards.length&&/5 sao/.test(r.summary)&&!/chưa có dữ liệu/.test(r.summary),r.summary)
    assert.ok([...r.roomCards,...(r.sponsored??[]).map(x=>x.card)].every(x=>five.has(x.room.hotelId)))
    const pair=ok(await g.say('So sánh giúp mình các phòng này'));assert.equal(pair.roomCards.length,2,pair.summary)
    assert.equal(ok(await g.say('So sánh hai phòng này')).roomCards.length,2)
    assert.match(ok(await g.say('Rẻ hơn nữa được không?')).summary,/5 sao/)
    const many=ok(await g.say('Tìm phòng cho 50 người gần Hồ Xuân Hương'));assert.equal(many.status,'NEEDS_INPUT');assert.match(many.summary,/tối đa 20 khách/)
    for(const x of ids)await db.hotel.update({where:{id:x.id},data:{stars:x.stars}})
  })
  await t.test('"thêm" walks through every hotel once, then says that is all, and an older answer keeps its own needs',async()=>{
    const g=await guest(),seen=[],hotels=r=>[...(r.sponsored??[]).map(x=>x.card),...r.roomCards].map(x=>x.room.hotelId)
    let r=ok(await g.say('Khách sạn nào gần Hồ Xuân Hương?'))
    const total=+/Có (\d+) khách sạn/.exec(r.summary)[1],asks=['thêm','khách sạn khác','xem thêm khách sạn nữa','còn nữa không']
    assert.match(r.summary,/nhắn "thêm"/);seen.push(...hotels(r))
    for(let i=0;i<12;i++){
      r=ok(await g.say(asks[i%4]));const now=hotels(r)
      assert.ok(!now.some(h=>seen.includes(h)),'repeated hotel');seen.push(...now)
      if(!now.length)break
      assert.match(r.summary,/gần Hồ Xuân Hương/);assert.match(r.summary,new RegExp('Đây là '+now.length+' khách sạn tiếp theo'))
    }
    // Hotels that miss a wish come after every one that meets them all, and say what is missing.
    assert.ok(seen.length>=total);assert.equal(hotels(r).length,0);assert.match(r.summary,/đã xem hết khách sạn/)
    const moved=await call(g.key,'contexts/'+g.ctx.id,'PATCH',{expectedRevision:g.ctx.revision,criteria:{...criteria,guests:1,checkIn:day(8),checkOut:day(9)},scope,source:'FORM',proposalId:null})
    assert.equal(moved.status,200,JSON.stringify(moved))
    const rows=(await call(g.key,'contexts/'+g.ctx.id+'/turns')).data.items,old=rows.find(x=>x.response.roomCards.length)
    assert.deepEqual([old.criteria.checkIn,old.criteria.guests],[criteria.checkIn,2]);assert.deepEqual(errors(schemas.Turn,old),[])
    assert.equal((await call(g.key,'assistant/turns/'+old.id)).data.criteria.checkOut,criteria.checkOut)
    const one=(await call(g.key,'hotels/'+old.response.roomCards[0].room.hotelId)).data;assert.ok(Array.isArray(one.facilities))
    assert.ok(!('pointSource' in one)&&!('bookingMode' in one)&&!('stars' in one))
  })
  await t.test('a paid hotel must meet the message, and server notes stay on the server',async()=>{
    const g=await guest(),r=await g.say('Tìm phòng dưới 900k mỗi đêm có giường đôi'),v=ok(r)
    assert.ok((v.sponsored??[]).every(({card})=>card.price.totalVnd/card.price.nights.length<=900000))
    assert.ok(!('finder' in v));assert.ok(!('finder' in (await call(g.key,'contexts/'+g.ctx.id+'/turns')).data.items[0].response))
  })
})
