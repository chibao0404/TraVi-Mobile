// Asks DeepSeek the same 18 questions with several prompt designs and prints the tokens DeepSeek counted. Costs a few US cents.
// Usage, with DATABASE_URL and DEEPSEEK_API_KEY set: node apps/api/scripts/measure-prompts.mjs before,after [result.json]
// before/after: order of the lists. uuid: ids instead of aliases. thinking: reasoning on. catalog: every room and price in the prompt.
import {writeFileSync} from 'node:fs'
const D='../dist/'
const {openDatabase}=await import(D+'core/database.js'),{openRooms}=await import(D+'modules/assistant/chat/room-chat.js'),{connect,steady}=await import(D+'modules/assistant/model/live-model.js')
const key=process.env.DEEPSEEK_API_KEY,db=openDatabase(process.env.DATABASE_URL),none='00000000-0000-4000-8000-000000000000'
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
const base={checkIn:'2027-01-10',checkOut:'2027-01-12',guests:2}
// message, what a right reading must contain
const rooms={'Đà Nẵng':[['Tìm khách sạn có hồ bơi, tối đa 1tr5 một đêm',{capVnd:1500000,capPer:'NIGHT'}],['Cho mình khách sạn gần cầu Rồng, có wifi',{amenities:['wifi']}],['Phòng nào rẻ nhất cho 3 người?',{cheapest:true,guests:3}],['Đổi sang Hội An từ 15/1 đến 17/1',{checkIn:'2027-01-15',checkOut:'2027-01-17'}]],
 'Đà Lạt':[['Khách sạn nào gần Hồ Xuân Hương?',{intent:'FIND'}],['Hủy phòng có được hoàn tiền không?',{intent:'CANCEL_POLICY'}],['Hai vợ chồng mình muốn phòng giường đôi, tổng 3 triệu cả kỳ',{guests:2,capVnd:3000000,capPer:'STAY',amenities:['double_bed']}],['Mình với ba mẹ cần chỗ yên tĩnh có ban công',{guests:3}]],
 'TP. Hồ Chí Minh':[['Chỗ ở có bàn làm việc và wifi mạnh',{amenities:['wifi','desk']}],['Tìm phòng hủy được, dưới 2 triệu mỗi đêm',{cancellable:true,capVnd:2000000,capPer:'NIGHT'}],['Còn khách sạn nào khác rẻ hơn không?',{another:true}],['Khách sạn ở trung tâm cho 4 người',{near:'c0',guests:4}]]}
const trips={'Đà Lạt':[['Lên lịch trình 3 ngày 2 đêm, thích thiên nhiên, đi thong thả',{nights:2,pace:'RELAXED',interests:['NATURE']}],['Lịch trình cho gia đình có trẻ nhỏ, ngân sách 5 triệu mỗi người',{budgetVnd:5000000,budgetPer:'PERSON',pace:'RELAXED'}],['Lên lịch đi được nhiều nơi nhất, mê kiến trúc',{pace:'PACKED',interests:['ARCHITECTURE']}]],
 'Đà Nẵng':[['Lên lịch trình 2 ngày 1 đêm thích văn hóa và mua sắm',{nights:1,interests:['CULTURE','SHOPPING']}],['Lịch trình nghỉ dưỡng, ngân sách 8 triệu cả chuyến',{budgetVnd:8000000,budgetPer:'TRIP',interests:['RELAX']}],['Lên lịch trình tâm linh cho 4 người',{guests:4,interests:['SPIRITUAL']}]]}
const jobs=[],capture=async(port,input)=>{let body;const c=connect({provider:'deepseek',key:'x',send:async(_,r)=>{body=JSON.parse(r.body);throw Error('stop')}});await c[port](input,AbortSignal.timeout(1000)).catch(()=>{});return body}
for(const [label,list] of Object.entries(rooms)){
  const place=await db.location.findFirstOrThrow({where:{label}})
  const stock=await db.roomType.findMany({where:{active:true,hotel:{locationId:place.id}},include:{hotel:{select:{name:true,address:true,facilities:true,stars:true}},roomBed:true,roomAttribute:true,rateDay:{where:{date:{in:[new Date('2027-01-10'),new Date('2027-01-11')]}}}}})
  for(const [text,want] of list){
    const o=await openRooms(db,{ownerId:none,contextId:none,text,criteria:{locationId:place.id,...base}},true)
    if(!o){jobs.push({kind:'room',text,skipped:true});continue}
    const ids=new Map([['p',o.sights],['h',o.hotels],['t',o.cities]])
    jobs.push({kind:'room',city:label,text,want,body:await capture('room',o.request),ids,stock:stock.map(r=>({hotel:r.hotel.name,address:r.hotel.address,stars:r.hotel.stars,facilities:r.hotel.facilities,room:r.name,capacity:r.capacity,beds:r.roomBed.map(b=>b.count+' '+b.type),price:r.rateDay.map(d=>Number(d.baseVnd+d.taxVnd+d.feeVnd))}))})
  }}
for(const [label,list] of Object.entries(trips)){
  const {id}=await db.location.findFirstOrThrow({where:{label}}),where={locationId:id,active:true}
  const known=[...await db.attraction.findMany({where,orderBy:[{priority:'desc'},{id:'asc'}],take:40}),...(await db.restaurant.findMany({where,orderBy:{id:'asc'},take:15})).map(f=>({...f,tags:[],outdoor:false}))]
  for(const [text,want] of list)jobs.push({kind:'trip',city:label,text,want,ids:new Map([['p',known]]),body:await capture('trip',{version:'trip-v1',today,text,current:base,hasPlan:false,places:known.map(({name,tags,outdoor},i)=>({alias:'p'+(i+1),name,tags,outdoor}))})})
}
await db.$disconnect()
const edit=(j,f)=>{const b=structuredClone(j.body),u=JSON.parse(b.messages[1].content);b.messages[1].content=JSON.stringify(f(u,b)??u);return b}
const other=(u,n)=>({...u,current:{...u.current,checkIn:'2027-02-'+String(n%20+1).padStart(2,'0'),checkOut:'2027-02-'+String(n%20+3).padStart(2,'0'),guests:n%4+1}})
const variants={
  current:j=>j.body,
  // Guests differ in dates and party, so both orders are asked with different ones each time.
  before:(j,n)=>edit(j,u=>{const {version,today,text,current,hasResults,hasPlan,...lists}=other(u,n);return {version,today,text,current,...(hasResults===undefined?{}:{hasResults}),...(hasPlan===undefined?{}:{hasPlan}),...lists}}),
  after:(j,n)=>edit(j,u=>steady(other(u,n))),
  textLast:j=>edit(j,({text,...u})=>({...u,text})),
  uuid:j=>edit(j,u=>{for(const [k,p] of [['places','p'],['hotels','h'],['cities','t']])if(u[k])u[k]=u[k].map((x,i)=>({...x,alias:j.ids.get(p)[i]?.id??x.alias}))}),
  thinking:j=>{const b=structuredClone(j.body);b.thinking={type:'enabled'};b.max_tokens=4000;return b},
  catalog:j=>j.stock?edit(j,u=>({...u,rooms:j.stock})):null
}
const right=(want,got)=>Object.entries(want).every(([k,v])=>Array.isArray(v)?v.every(x=>(got?.[k]??[]).includes(x)):(got?.[k]??(k==='capPer'?'NIGHT':k==='budgetPer'?'TRIP':null))===v)
const only=process.argv[2]?.split(',')??Object.keys(variants),rows=[]
await Promise.all(only.map(async name=>{
  for(const j of jobs){
    const body=!j.skipped&&variants[name](j,jobs.indexOf(j));if(!body)continue
    const at=Date.now(),r=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',signal:AbortSignal.timeout(30000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body)}).catch(e=>({ok:false,status:e.name}))
    if(!r.ok){rows.push({name,kind:j.kind,text:j.text,error:r.status});continue}
    const {usage:u,choices}=await r.json();let got;try{got=JSON.parse(choices[0].message.content)}catch{}
    rows.push({name,kind:j.kind,city:j.city,text:j.text,in:u.prompt_tokens,hit:u.prompt_cache_hit_tokens,miss:u.prompt_cache_miss_tokens,out:u.completion_tokens,reason:u.completion_tokens_details?.reasoning_tokens??0,ms:Date.now()-at,ok:right(j.want,got),...(right(j.want,got)?{}:{want:j.want,got})})
  }}))
writeFileSync(process.argv[3]??'/dev/null',JSON.stringify(rows,null,1))
for(const name of only)for(const kind of ['room','trip']){
  const x=rows.filter(r=>r.name===name&&r.kind===kind&&!r.error);if(!x.length)continue
  const a=k=>Math.round(x.reduce((n,r)=>n+r[k],0)/x.length);console.log(name,kind,'n',x.length,'in',a('in'),'hit',a('hit'),'miss',a('miss'),'out',a('out'),'reason',a('reason'),'ms',a('ms'),'right',x.filter(r=>r.ok).length)
}
console.log('skipped',jobs.filter(j=>j.skipped).map(j=>j.text),'errors',rows.filter(r=>r.error).length)
for(const r of rows.filter(r=>!r.error&&!r.ok))console.log(r.name,r.text,JSON.stringify(r.want),JSON.stringify(r.got)?.slice(0,300))
