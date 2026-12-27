import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {CatalogService} from '../../catalog/catalog.service.js'
import {matches,schemas} from '../../../core/contract.js'
import {WeatherService} from '../../weather/weather.service.js'
import {fixtureLocation} from '../action/fixture-location.js'
import {answerRooms,listedLast,openRead,openRooms} from '../chat/room-chat.js'
import {amenityText,moreText} from '../chat/room-reader.js'
import {answerBooking,bookingText} from '../chat/booking-chat.js'
import {answerAbout,pointsAt} from '../chat/about-chat.js'
import {answerService,serviceOf} from '../chat/service-chat.js'
import {answerCompare,compareText} from '../chat/compare-chat.js'
import {answerWatch,watchText} from '../chat/watch-chat.js'
import {answerInvalid} from '../chat/invalid-chat.js'
import {closeTurn,emptyAnswer} from '../chat/card-answer.js'
import {type Lists,type ReadAsk,readRequest,understand,type Understood} from '../chat/reading.js'
import {answerStayWeather,stayWeatherText} from '../chat/weather-chat.js'
import {plusDays} from '../chat/stay-words.js'
import {answerTrip,lastTrip} from '../chat/trip-chat.js'
import {tripText} from '../chat/trip-reader.js'
import {personalData,privateText} from '../intent/intent.js'
import {explicitPriceSort,normalize} from '../intent/language.js'
import {injection,plan} from '../intent/policy.js'
import {lockAdmission} from '../model/admission.js'
import {FixtureModel} from '../model/model-gateway.js'
import {permitted,processing,type Session,type TurnRequest} from '../turn.store.js'
import {chooseTool} from './choose-tool.js'
import {explainRooms,wordAnswer} from './compose-answer.js'
import {draftAnswer} from './draft-answer.js'
import {followUp} from './follow-up.js'
import {publishAnswer} from './publish-answer.js'
import {readBooking} from './read-booking.js'
import {type Ads,readRooms} from './read-rooms.js'
import {readWeather} from './read-weather.js'
import {reviewPlan} from './review-plan.js'
import {rulePlan} from './rule-plan.js'
import {semanticPlan} from './semantic-plan.js'
import {phaseOf,type Turn} from './turn-state.js'

/**
 * One message, step by step: open chat for rooms and trips first, otherwise
 * follow up → plan → review → choose a tool → read real data → word it → publish.
 */
@Injectable()
export class TurnWorkflow{
  constructor(private readonly db:PrismaClient,private readonly weather:WeatherService,private readonly model:FixtureModel,private readonly catalog:CatalogService){}
  /** Runs in the background. A failure still closes the turn with a plain answer. */
  async start(req:Session,request:TurnRequest,dispatch:FixtureModel['semantic']){
    try{
      try{await this.run(req,request,dispatch)}finally{dispatch?.finish?.(request.turnId)}
    }catch(e){
      // The message only, never what the guest wrote.
      if((e as Error).message!=='expired')console.warn('chat.turn_failed',(e as Error).name,(e as Error).message.split('\n')[0].slice(0,120))
      await this.degrade(req,request).catch(()=>{})
    }
  }
  private degrade(req:Session,b:TurnRequest){
    const {turnId:id,contextId}=b,ownerId=req.user.id
    return this.db.$transaction(async tx=>{
      await lockAdmission(tx)
      await tx.$executeRaw`SELECT id FROM search_context WHERE id=${contextId}::uuid FOR UPDATE`
      const current=await tx.searchContext.findFirst({where:{id:contextId,ownerId,revision:b.contextRevision,expiresAt:{gt:new Date()}}})
      const valid=current&&await permitted(tx,current,req)
      const fallback={turnId:id,contextRevision:b.contextRevision,status:'DEGRADED',summary:'Mình chưa thể kiểm tra dữ liệu lúc này.',
        roomCards:[],resultSetId:null,actions:[],proposedPatch:null,evidence:[],evidenceRefs:[],warnings:[]}
      await tx.conversationTurn.updateMany({where:{id,ownerId,...processing,leaseUntil:{gt:new Date()}},
        data:valid?{state:'COMPLETED',stage:'DONE',validatedResponse:fallback}:{state:'STALE',stage:'DONE',errorCode:'CONTEXT_STALE'}})
    })
  }
  private async run(req:Session,request:TurnRequest,dispatch:FixtureModel['semantic']){
    const {db,model}=this,{turnId:id,contextId,contextRevision:revision,text}=request,ownerId=req.user.id
    const phase=phaseOf(db,req,request)
    const context=await phase('PLANNING')
    if(!context)return
    const criteria=context.criteria as any,scope=context.scope as any
    const turn:Turn={id,ownerId,contextId,revision,request,criteria,scope,independent:!scope.stayId&&!scope.bookingId,
      dispatch,semantic:!!dispatch,actionMode:dispatch?.fixtureVersion==='action_v1',phase,
      search:()=>this.catalog.searchContext(ownerId,contextId,{expectedRevision:revision,limit:100,cursor:null},true)}
    if(!turn.semantic&&await this.openChat(turn))return
    const parent=await followUp(db,turn)
    if(turn.actionMode&&(!turn.independent||scope.roomId||scope.imageId||criteria.locationId!==fixtureLocation()||request.parentTurnId&&!parent.linked))throw Error('FIXTURE_SCOPE')
    const planned=turn.semantic?await semanticPlan(db,model,turn,parent):await rulePlan(model,turn,parent)
    if(!planned)return
    const review=reviewPlan(turn,planned),{policy,flow,slots}=review
    const choice=await chooseTool(db,model,turn,review,planned.selection)
    if(!choice)return
    const {intent,selected,invoke}=choice
    const draft=draftAnswer(id,revision,intent),{out,action,clarify}=draft
    let ads:Ads=[]
    if(intent.change){
      const changed={...criteria,...intent.change}
      if(scope.bookingId||!matches(schemas.Criteria,changed))clarify('Hãy mở Tìm phòng để chỉnh nhu cầu riêng.')
      else out.proposedPatch={proposalId:randomUUID(),baseRevision:revision,criteria:changed,source:'CHAT',requiresConfirmation:!(intent.change.sort==='PRICE_ASC'&&Object.keys(intent.change).length===1&&explicitPriceSort(text))}
    }
    if(intent.tool){
      if(!await phase('RETRIEVING'))return
      if(intent.tool==='get_my_booking')await readBooking(db,turn,draft)
      else if(intent.tool==='get_weather')await readWeather(this.weather,turn,draft)
      else{
        const read=await readRooms(db,turn,draft,{...planned,selected,tool:intent.tool})
        if(!read)return
        ads=read.ads
      }
    }
    if(out.status==='NEEDS_INPUT'&&!scope.bookingId&&!scope.stayId){
      if(policy.resume)action('EDIT_SEARCH',id,'Xác nhận và tiếp tục')
      if(policy.amount){
        const days=(Date.parse(criteria.checkOut)-Date.parse(criteria.checkIn))/86400000
        if(policy.resume!=='dates')action('EDIT_SEARCH',id,'Toàn kỳ · '+policy.amount+' VND')
        if(!Number.isInteger(days)||days<=0||policy.resume==='dates')action('EDIT_SEARCH',id,'Mỗi đêm · '+policy.amount+' VND/đêm')
        else if(days*policy.amount<=2147483647)action('EDIT_SEARCH',id,'Mỗi đêm · '+days+' đêm · '+days*policy.amount+' VND')
      }
    }
    if(intent.tool&&intent.summary&&out.summary!==intent.summary)out.summary=intent.summary+out.summary
    if(!await phase('COMPOSING'))return
    const safe=JSON.parse(JSON.stringify(out))
    if(!await phase('VALIDATING'))return
    if(turn.semantic&&safe.roomCards.length&&intent.tool==='search_rooms')await explainRooms(db,model,turn,safe)
    if(invoke&&!await wordAnswer(db,model,turn,safe,intent))return
    if(turn.independent&&(safe.resultSetId||safe.proposedPatch||safe.status==='NEEDS_INPUT')){
      safe.displayV1={criteria,resume:!!policy.resume||!!policy.change&&planned.selection.search,
        ...(slots?{slots,...(slots.guests?{guests:slots.guests}:{})}:policy.slots??{})}
    }
    await publishAnswer(turn,safe,planned,flow,ads)
  }
  /** Rooms and trips in the guest's own words. True when this message was answered here. */
  private async openChat(turn:Turn){
    const {db,model,weather}=this,{id,ownerId,contextId,revision,request:{text},criteria,scope,independent,phase,search}=turn
    if(independent&&!scope.roomId&&serviceOf(text)==='PHONE_GIVEN')return answerService({id,ownerId,contextId,revision,text,criteria},{db,search,phase})
    const asked={id,ownerId,contextId,revision,text,criteria}
    if(model.read&&!scope.roomId&&!scope.imageId&&text.length<=500){
      // These never leave TraVi, so no model can judge them.
      if(personalData(text))return answerInvalid(asked,'PERSONAL_DATA',{phase})
      const read=await this.read(turn)
      if(read)return this.answerRead(turn,read)
    }
    // From here on the words are read by TraVi's own readers: there is no model, or it did not answer.
    if(privateText(text)||injection.test(normalize(text)))return false
    if(stayWeatherText(text,!!scope.bookingId)&&!bookingText(text,!!scope.bookingId)&&await answerStayWeather({...asked,bookingId:scope.bookingId??null},{db,model,weather,phase}))return true
    if(bookingText(text,!!scope.bookingId)&&await answerBooking({...asked,bookingId:scope.bookingId??null},{db,phase}))return true
    if(independent&&!scope.roomId&&text.length<=500){
      if(watchText(text)&&await answerWatch(asked,{db,search,phase}))return true
      if(!/\bso sanh\b/.test(normalize(text))&&pointsAt(text)===null&&await answerService(asked,{db,search,phase}))return true
      if(compareText(text)&&await answerCompare(asked,{db,search,phase}))return true
      if(await answerAbout(asked,{db,search,phase}))return true
    }
    const trip=await lastTrip(db,ownerId,contextId)
    if(tripText(text,!!trip)&&!(trip&&moreText(text)&&await listedLast(db,ownerId,contextId))){
      await answerTrip({...asked,independent,previous:trip},{db,model,weather,phase,search})
      return true
    }
    if(!independent||text.length>500||scope.roomId)return false
    const covered=({status,tool,summary}:ReturnType<typeof plan>)=>status!=='ANSWER'||tool==='search_rooms'||tool==='get_room_details'&&amenityText(text)||!!summary?.startsWith('Hiện mình chỉ hỗ trợ')
    const rooms=await openRooms(db,asked,!!model.live&&!model.read&&covered(plan(text,criteria)))
    if(!rooms)return false
    await answerRooms(asked,rooms,{db,model,search,phase})
    return true
  }  /** One call puts the message into one checked structure. Null when the model is away or its answer does not fit. */
  private async read({id,ownerId,contextId,revision,request:{text},criteria,scope,phase}:Turn){
    const {db,model}=this,asked={id,ownerId,contextId,text,criteria}
    const trip=await lastTrip(db,ownerId,contextId),answers=await db.conversationTurn.findMany({where:{ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:12,select:{validatedResponse:true}})
    const {request,lists}=await readRequest(db,asked,{bookingOpen:!!scope.bookingId,hasPlan:!!trip&&trip.plan.locationId===criteria.locationId,hasResults:answers.some(a=>(a.validatedResponse as {roomCards?:unknown[]}|null)?.roomCards?.length)})
    try{return {read:understand(await model.call('reader',id,ownerId,revision,request,()=>phase('PLANNING')),lists),request,lists,trip}}
    catch(e){console.warn('chat.reading_failed',(e as Error).message.slice(0,40));return null}
  }
  /** Every branch below looks at the structure only, never at the words. False when a booking or a stay is open and another path answers. */
  private async answerRead(turn:Turn,{read,request,lists,trip}:{read:Understood,request:ReadAsk,lists:Lists,trip:Awaited<ReturnType<typeof lastTrip>>}):Promise<boolean>{
    const {db,model,weather}=this,{id,ownerId,contextId,revision,request:{text},criteria,scope,independent,phase,search}=turn
    const asked={id,ownerId,contextId,revision,text,criteria},bookingId=scope.bookingId??null,deps={db,search,phase}
    if(!read.question_valid)return answerInvalid(asked,read.invalid_reason!,deps)
    switch(read.intent){
      case 'STAY_WEATHER':if(await answerStayWeather({...asked,bookingId},{db,model,weather,phase},true))return true;return this.answerWeather(turn,read,lists)
      case 'WEATHER':return bookingId?answerStayWeather({...asked,bookingId},{db,model,weather,phase},true):this.answerWeather(turn,read,lists)
      case 'MY_BOOKING':return answerBooking({...asked,bookingId},deps,read.booking_request)
      case 'TRIP':case 'TRIP_EDIT':await answerTrip({...asked,independent,previous:trip,read,lists},{db,model,weather,phase,search});return true
    }
    if(!independent)return false
    if(read.intent==='NONE'){
      const out={...emptyAnswer(asked),status:'NEEDS_INPUT',summary:'Mình chưa có thông tin để trả lời câu này. Mình giúp được: tìm và so sánh phòng, lên lịch trình, thời tiết kỳ ở và đơn đã đặt.'}
      if(await phase('VALIDATING'))await phase('DONE',tx=>closeTurn(tx,id,out,'chat-v2'))
      return true
    }
    if(read.intent==='SERVICE'&&await answerService(asked,deps,read.service_topic??'HELP'))return true
    if(read.intent==='WATCH_PRICE')return answerWatch(asked,deps,read)
    // Two cities and no hotel is a question about where to go, which the search asks back.
    if((read.intent==='COMPARE'&&!(read.cityIds.length>1&&!read.hotelIds.length)||read.intent==='UPGRADE')&&await answerCompare(asked,deps,read))return true
    // A hotel in another city is found by the search, which moves there first.
    if((read.intent==='ABOUT'||read.intent==='BOOK'||read.intent==='ABOUT_ALL')&&!(read.unknown_hotels.length&&!read.hotelIds.length)&&await answerAbout(asked,deps,read))return true
    const rooms=await openRead(db,asked,read,request,lists)
    if(!rooms)return false
    await answerRooms(asked,rooms,{db,model,search,phase})
    return true
  }
  /** The forecast of the place and days being searched, or of those in the message. */
  private async answerWeather(turn:Turn,read:Understood,{cities}:Lists){
    const {id,revision,criteria,phase}=turn,c={...criteria,...(read.cityIds[0]?{locationId:read.cityIds[0]}:{}),...(read.stay.check_in?{checkIn:read.stay.check_in,checkOut:read.stay.check_out??plusDays(read.stay.check_in,1)}:{})}
    const draft=draftAnswer(id,revision,{status:'ANSWER',summary:''}),{out}=draft,label=cities.find(x=>x.id===c.locationId)?.label
    if(read.destination.unlisted)draft.clarify('TraVi chưa có dữ liệu thời tiết ở '+read.destination.unlisted+'.')
    else if(!label||!c.checkIn||!c.checkOut)draft.clarify('Bạn chọn điểm đến và ngày ở để mình xem dự báo nhé.')
    else{
      if(!await phase('RETRIEVING'))return true
      await readWeather(this.weather,{...turn,criteria:c},draft)
      out.summary=label+': '+out.summary
    }
    if(await phase('VALIDATING'))await phase('DONE',async tx=>{
      for(const {version,...e} of out.evidence)await tx.evidence.create({data:{...e,turnId:id,resourceVersion:version}})
      await closeTurn(tx,id,out,'chat-v2')
    })
    return true
  }
}
