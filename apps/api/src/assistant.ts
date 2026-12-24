import {decide} from './action-adapter.js'
import {ComposerUnavailable} from './action-wire.js'

import {explicitPriceSort} from './language.js'
import {guardDecision,authorize,fixtureSelection,privateText,refused,candidateFacts,compose} from './assistant-intent.js'
import {searchSlots} from './search-intent.js'
import {semanticInput,semanticSchema,acceptSemantic} from './semantic.js'
import {FixtureModel,valid as matchesSemantic,projection,occupied,detached,checkRead,fixtureMode} from './fixture-model.js'
import {Controller,Get,Post,Delete,Req,Body,Query,Param,UseGuards,HttpCode} from '@nestjs/common'
import {PrismaClient,Prisma} from '@prisma/client'
import {randomUUID,createHash} from 'node:crypto'
import {Guard,fail,envelope,matches,schemas} from './identity.js'
import {isDeepStrictEqual} from 'node:util'
import {CatalogController, rank} from './catalog.js'
import {WeatherService} from './weather.js'
import {normalize,plan} from './assistant-policy.js'

type Tx=Prisma.TransactionClient
type Session={user:{id:string,kind:string},authExpiry:number}
import {fixtureLocation} from './identity.js'
const day=86400000
const uuid=(id:string)=>matches({type:'string',format:'uuid'},id)?id:fail(400,'INVALID_INPUT')
const missing=()=>fail(404,'NOT_FOUND')
const fields={id:true,contextId:true,contextRevision:true,stage:true,state:true,userText:true,validatedResponse:true,errorCode:true,createdAt:true}
function dto({validatedResponse,...row}:any,appliedRevision?:number|null){
 const patch=validatedResponse?.proposedPatch
 if(patch){
   patch.expiresAt=new Date(+row.createdAt+300000).toISOString()
   if(appliedRevision!=null)patch.appliedRevision=appliedRevision
   if(Date.parse(patch.expiresAt)<=Date.now()&&appliedRevision==null)validatedResponse.proposedPatch=null
 }
 const displayV1=validatedResponse?.displayV1
 if(!displayV1)return {...row,response:validatedResponse}
 const {displayV1:_,...response}=validatedResponse
 return {...row,response,displayV1}
}
const processing={state:'PROCESSING'}
const lock=(tx:Tx)=>tx.$executeRaw`SELECT pg_advisory_xact_lock(600610)`
const hash=(body:any)=>createHash('sha256').update(JSON.stringify(body,Object.keys(body).sort())).digest('hex')
async function permitted(tx:Tx,ctx:any,req:Session){
  const ownerId=req.user.id,scope=ctx.scope
  if(scope.bookingId||scope.stayId){
    if(req.user.kind!=='REGISTERED')return false
    if(scope.bookingId&&!await tx.booking.count({where:{id:scope.bookingId,ownerId,criteriaSnapshot:{equals:ctx.criteria},...(scope.stayId?{stayId:scope.stayId}:{})}}))return false
    if(scope.stayId&&!await tx.stay.count({where:{id:scope.stayId,ownerId,deletedAt:null}}))return false
  }
  return req.authExpiry>Date.now()&&+ctx.expiresAt>Date.now()
}
async function expire(tx:Tx){
  const now=new Date()
  await tx.usageLedger.updateMany({where:{state:'RESERVED',createdAt:{lte:new Date(Date.now()-35000)}},data:{state:'UNKNOWN'}})
  const dead=await tx.conversationTurn.updateManyAndReturn({where:{...processing,leaseUntil:{lte:now}},
    data:{state:'FAILED',stage:'DONE',errorCode:'TIMEOUT'},select:{id:true}})
  if(dead.length)await tx.usageLedger.updateMany({where:{workflowId:{in:dead.map(x=>x.id)},state:'RESERVED'},data:{state:'UNKNOWN'}})
}
@Controller('api/v1')
@UseGuards(Guard)
export class Assistant {
  private readonly catalog:CatalogController
  private timer?:ReturnType<typeof setInterval>
  constructor(private db:PrismaClient,private weather:WeatherService,private model:FixtureModel){
    this.catalog=new CatalogController(db)
  }
  onModuleInit(){
    this.timer=setInterval(()=>void this.cleanup().catch(()=>{}),15000)
    this.timer.unref()
  }
  onModuleDestroy(){clearInterval(this.timer)}
  async cleanup(){
    await this.db.$transaction(async tx=>{
      await lock(tx);await expire(tx)
      const expired={expiresAt:{lte:new Date()}}
      await tx.conversationTurn.deleteMany({where:expired})
      await tx.contextProposal.deleteMany({where:expired})
      await tx.mediaRequest.updateMany({where:{state:'PROCESSING',createdAt:{lte:new Date(Date.now()-60000)}},data:{state:'FAILED',mediaDeletedAt:new Date()}})
      await tx.mediaRequest.deleteMany({where:expired})
      await tx.usageLedger.deleteMany({where:{createdAt:{lte:new Date(Date.now()-30*day)}}})
    })
  }
  @Post('assistant/turns') @HttpCode(202)
  async create(@Req() req:Session,@Body() b:any){
    if(!b||Object.keys(b).filter(k=>k!=='parentTurnId').sort().join(',')!=='analysisId,contextId,contextRevision,inputSource,resultSetId,text,turnId'||
      b.inputSource!=='TEXT'||b.analysisId!==null||typeof b.text!=='string'||!b.text.trim()||b.text.length>2000||
      !Number.isSafeInteger(b.contextRevision)||b.contextRevision<1)fail(400,'INVALID_INPUT')
    const id=uuid(b.turnId),contextId=uuid(b.contextId),ownerId=req.user.id,requestHash=hash(b)
    if(Object.hasOwn(b,'parentTurnId'))uuid(b.parentTurnId)
    if(b.resultSetId!==null)uuid(b.resultSetId)
    const dispatch=this.model.semantic
    const receipt=await this.db.$transaction(async tx=>{
      await lock(tx);await expire(tx)
      const old=await tx.conversationTurn.findUnique({where:{id},select:{...fields,ownerId:true,requestHash:true,expiresAt:true}})
      if(old){
        const {ownerId:user,requestHash:key,expiresAt,...view}=old
        if(user!==ownerId||!view.userText||expiresAt<=new Date())return missing()
        if(requestHash!==key)fail(409,'IDEMPOTENCY_CONFLICT')
        return {view,fresh:false}
      }
      const ctx=await tx.searchContext.findFirst({where:{id:contextId,ownerId,expiresAt:{gt:new Date()}}})
      if(!ctx)return missing()
      if(ctx.revision!==b.contextRevision)fail(409,'CONTEXT_STALE')
      const scope=ctx.scope as any
      if((scope.bookingId||scope.stayId)&&req.user.kind!=='REGISTERED')return missing()
      if(!await permitted(tx,ctx,req))return missing()
      if(occupied(ownerId)||await tx.mediaRequest.count({where:{ownerId,...processing}})||await tx.conversationTurn.count({where:{ownerId,...processing}}))fail(409,'TURN_IN_PROGRESS')
      const recent=(ms:number)=>tx.conversationTurn.count({where:{ownerId,createdAt:{gt:new Date(Date.now()-ms)}}})
      if(await tx.mediaRequest.count({where:processing})+await tx.conversationTurn.count({where:processing})+await detached(tx)>=2||fixtureMode()==='limited'||await recent(60000)>=5||await recent(day)>=30)fail(429,'RATE_LIMITED')
      const view=await tx.conversationTurn.create({select:fields,data:{id,ownerId,contextId,requestHash,contextRevision:ctx.revision,
        userText:b.text,state:'PROCESSING',stage:'RECEIVED',expiresAt:new Date(Date.now()+7*day),
        leaseUntil:new Date(Date.now()+35000),modelId:dispatch?'mock':'fixture',promptVersion:dispatch?.fixtureVersion??(dispatch?'intent-v4':'text-planner-v1'),schemaVersion:'text-final-v1'}})
      return {view,fresh:true}
    })
    if(receipt.fresh)setImmediate(()=>void this.run(req,b,dispatch).finally(()=>dispatch?.finish?.(id)).catch(async()=>{
      await this.db.$transaction(async tx=>{
        await lock(tx)
        await tx.$executeRaw`SELECT id FROM search_context WHERE id=${contextId}::uuid FOR UPDATE`
        const current=await tx.searchContext.findFirst({where:{id:contextId,ownerId,revision:b.contextRevision,expiresAt:{gt:new Date()}}})
        const valid=current&&await permitted(tx,current,req)
        const fallback={turnId:id,contextRevision:b.contextRevision,status:'DEGRADED',summary:'Mình chưa thể kiểm tra dữ liệu lúc này.',
          roomCards:[],resultSetId:null,actions:[],proposedPatch:null,evidence:[],evidenceRefs:[],warnings:[]}
        await tx.conversationTurn.updateMany({where:{id,ownerId,...processing,leaseUntil:{gt:new Date()}},
          data:valid?{state:'COMPLETED',stage:'DONE',validatedResponse:fallback}:{state:'STALE',stage:'DONE',errorCode:'CONTEXT_STALE'}})
      })
    }).catch(()=>{}))
    return envelope(dto(receipt.view))
  }
  @Get('assistant/turns/:id')
  async get(@Req() req:Session,@Param('id') id:string){
    const row=await this.db.conversationTurn.findFirst({where:{id:uuid(id),ownerId:req.user.id,userText:{not:null},expiresAt:{gt:new Date()}},select:fields})
    if(!row)return missing()
    const patch=(row.validatedResponse as any)?.proposedPatch
    const proof=patch?await this.db.contextProposal.findFirst({where:{id:patch.proposalId,contextId:row.contextId,ownerId:req.user.id}}):null
    return envelope(dto(row,proof?.appliedRevision))
  }
  @Get('contexts/:id/turns')
  async history(@Req() req:Session,@Param('id') id:string,@Query() q:any){
    const ownerId=req.user.id,contextId=uuid(id),limit=Number(q.limit??20)
    if(!Number.isInteger(limit)||limit<1||limit>50)fail(400,'INVALID_INPUT')
    if(!await this.db.searchContext.count({where:{id:contextId,ownerId}}))return missing()
    const where={ownerId,contextId,userText:{not:null},expiresAt:{gt:new Date()}}
    if(q.cursor&&!await this.db.conversationTurn.count({where:{...where,id:uuid(q.cursor)}}))return missing()
    const rows=await this.db.conversationTurn.findMany({where,select:fields,orderBy:[{createdAt:'desc'},{id:'desc'}],
      take:limit+1,...(q.cursor?{cursor:{id:q.cursor},skip:1}:{})})
    const proposals=rows.map(row=>(row.validatedResponse as any)?.proposedPatch?.proposalId).filter(Boolean)
    const revisions=proposals.length?await this.db.contextProposal.findMany({where:{ownerId,contextId,id:{in:proposals}},select:{id:true,appliedRevision:true}}):[]
    return envelope({items:rows.slice(0,limit).map(x=>dto(x,revisions.find(r=>r.id===(x.validatedResponse as any)?.proposedPatch?.proposalId)?.appliedRevision)),nextCursor:rows.length>limit?rows[limit-1].id:null})
  }
  @Delete('assistant/turns/:id')
  async cancel(@Req() req:Session,@Param('id') id:string){
    const ownerId=req.user.id
    await this.db.$transaction(async tx=>{
      await lock(tx)
      const where={id:uuid(id),ownerId,userText:{not:null}}
      if(!await tx.conversationTurn.count({where}))return missing()
      const row=await tx.conversationTurn.findFirst({where})
      const response=row?.validatedResponse as any
      if(row?.promptVersion==='action_v1'&&response?.displayV1?.resume&&!response.displayV1.ackRevision){
        await tx.conversationTurn.updateMany({where:{...where,validatedResponse:{equals:response}},data:{state:'CANCELLED',validatedResponse:Prisma.DbNull}})
      }
      if(response?.proposedPatch){
        const removed=await tx.contextProposal.deleteMany({where:{id:response.proposedPatch.proposalId,ownerId,appliedRevision:null}})
        if(removed.count)await tx.conversationTurn.update({where:{id},data:{validatedResponse:{...response,proposedPatch:null,summary:'Đã hủy đề xuất. Nhu cầu không thay đổi.'}}})
      }
      await tx.conversationTurn.updateMany({where:{...where,...processing},data:{state:'CANCELLED',stage:'DONE'}})
    })
    return envelope({ok:true})
  }
  @Delete('contexts/:id/history')
  async erase(@Req() req:Session,@Param('id') id:string){
    const ownerId=req.user.id,contextId=uuid(id)
    await this.db.$transaction(async tx=>{
      await lock(tx)
      if(!await tx.searchContext.count({where:{id:contextId,ownerId}}))return missing()
      const where={ownerId,contextId}
      await tx.evidence.deleteMany({where:{conversationTurn:where}})
      await tx.contextProposal.deleteMany({where:{...where,source:'CHAT'}})
      await tx.conversationTurn.updateMany({where,data:{state:'CANCELLED',stage:'DONE',userText:null,validatedResponse:Prisma.DbNull}})
    })
    return envelope({ok:true})
  }
  private async run(req:Session,b:any,dispatch:FixtureModel['semantic']){
    const id=b.turnId,ownerId=req.user.id,contextId=b.contextId,revision=b.contextRevision
    const phase=async(stage:string,publish?:(tx:Tx)=>Promise<void>)=>this.db.$transaction(async tx=>{
      await lock(tx)
      const row=await tx.conversationTurn.findFirst({where:{id,ownerId,...processing,leaseUntil:{gt:new Date()}}})
      if(!row)throw Error('closed')
      await tx.$executeRaw`SELECT id FROM search_context WHERE id=${contextId}::uuid FOR UPDATE`
      const ctx=await tx.searchContext.findFirst({where:{id:contextId,revision,ownerId,expiresAt:{gt:new Date()}}})
      const scope=ctx?.scope as any
      if(!ctx||!await permitted(tx,ctx,req)){
        await tx.conversationTurn.update({where:{id},data:{state:'STALE',stage:'DONE',errorCode:'CONTEXT_STALE'}})
        return null
      }
      if(publish)await publish(tx)
      else await tx.conversationTurn.update({where:{id},data:{stage}})
      return ctx
    })
    const ctx=await phase('PLANNING')
    if(!ctx)return
    const c=ctx.criteria as any,scope=ctx.scope as any
    const semantic=!!dispatch
    const actionMode=dispatch?.fixtureVersion==='action_v1'
    const independent=!scope.stayId&&!scope.bookingId
    const previous=independent&&b.parentTurnId
      ?await this.db.conversationTurn.findFirst({where:{ownerId,contextId,id:{not:id},expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}]})
      :null
    const prior=previous?.validatedResponse as any
    const linked=previous?.state==='COMPLETED'&&previous.id===b.parentTurnId&&
      Date.now()-previous.createdAt.getTime()<300000&&(prior?.displayV1?.ackRevision??previous.contextRevision)===revision
    const parent=linked&&!prior.displayV1?.ackRevision&&Date.parse(prior.displayV1?.slots?.until)>Date.now()?prior.displayV1?.slots:undefined
    if(actionMode&&(!independent||scope.roomId||scope.imageId||c.locationId!==fixtureLocation()||b.parentTurnId&&!linked))throw Error('FIXTURE_SCOPE')
    let selected:string|undefined
    let referencedSet:string|undefined
    let originTurn:string|undefined
    let pair:string[]|undefined
    let policy:ReturnType<typeof plan>,selection:ReturnType<typeof fixtureSelection>
    let flow:ReturnType<typeof searchSlots>
    if(semantic){
      let decision=refused
      if(!privateText(b.text)){
        const recent=linked&&(!b.resultSetId||actionMode)?await this.db.conversationTurn.findMany({where:{contextId,ownerId,state:'COMPLETED',expiresAt:{gt:new Date()}},
          orderBy:[{createdAt:'desc'},{id:'desc'}],take:4,select:{id:true,validatedResponse:true,createdAt:true,contextRevision:true}}):[]
        // Bind only the visible cards. Never expose or replace a stale explicit set with history.
        const latest=recent.find(({validatedResponse:r}:any)=>r?.displayV1?.result||r?.resultSetId)
        const response=latest?.validatedResponse as any
        const page=response?.displayV1?.result
        // A confirmed continuation belongs to its ACK revision, not the prompting turn.
        const displayRevision=page?response.displayV1.ackRevision:latest?.contextRevision
        const previousId=latest&&displayRevision===revision&&Date.now()-latest.createdAt.getTime()<300000?
          page?.resultSetId??response?.resultSetId:null
        // S15 can retain the Browse page ID when replying to a later chat result.
        // Only the chat result can supply aliases. Both sets must still agree in order.
        const setId=actionMode&&previousId?previousId:b.resultSetId??previousId
        const binding=setId?await this.db.resultSet.findFirst({where:{id:setId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}}):null
        if(actionMode&&b.resultSetId&&b.resultSetId!==setId){
          const browse=await this.db.resultSet.findFirst({where:{id:b.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}})
          if(!browse||!binding||!isDeepStrictEqual(browse.roomIds,binding.roomIds))throw Error('NOT_VISIBLE')
        }
        const members=Array.isArray(binding?.roomIds)?binding.roomIds.filter((v):v is string=>typeof v==='string'):[]
        // A valid Search page establishes scope, not proof of which cards the user saw.
        if(actionMode&&setId&&!binding)throw Error('NOT_VISIBLE')
        const visible:string[]=actionMode&&!previousId?[]:previousId?(page?.items??response?.roomCards??[]).map((x:any)=>x.room.id):members
        const ids=visible.every(id=>members.includes(id))&&new Set(visible).size===visible.length?visible.slice(0,3):[]
        const rooms=ids.length?await this.db.roomType.findMany({where:{id:{in:ids},active:true,hotel:{locationId:c.locationId}},select:{id:true,name:true}}):[]
        const bound=ids.map(id=>rooms.find(room=>room.id===id)).filter((r):r is {id:string,name:string}=>!!r)
        if(ids.length!==bound.length||bound.some(r=>privateText(r.name)||r.name.length>80))throw Error('UNSAFE_BINDING')
        const source=bound.length?previousId?'PREVIOUS':'CURRENT':'NONE'
        const timezone='Asia/Ho_Chi_Minh'
        const today=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone}).format(Date.now())
        const request={version:'plan-context-v3',today,timezone,scope:scope.bookingId?'Y':scope.stayId?'X':'N',
          criteria:{arrival:c.checkIn,departure:c.checkOut,guests:c.guests,total:c.budgetTotalVnd,sort:c.sort,mandatory:c.mandatory,preferences:c.preferences?.map(({attribute,value}:any)=>({attribute,value}))},
          parent:null,recent:[],...(source==='NONE'?{}:{binding:source}),
          aliases:bound.map(({name},i)=>({alias:'r'+(i+1),label:name})),text:b.text}
        const proposal=await this.model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'),dispatch)
        if(actionMode){
          const current=await phase('PLANNING')
          if(!current)return
          const now=Date.now()
          const binding={owner:ownerId,scope:'current_search',contextId,revision,expires:+current.expiresAt}
          const result=decide(proposal,b.text,{
            actor:ownerId,activeTurn:id,now,today,turn:{...binding,id,cancelled:false},
            context:{...c,...binding,destination:'Đà Lạt'},
            display:{...binding,expires:latest?Math.min(binding.expires,+latest.createdAt+300000):0,
              rooms:bound.map((room,i)=>({...room,alias:'r'+(i+1)}))},allowed:new Set(members)},diagnostic=>{
              // Fixed codes and booleans only. Never emit the original proposal or source.
              if(dispatch?.actionLog)console.info(JSON.stringify({event:'MONEY_VALIDATION',...diagnostic}))
            },resolution=>{
              if(dispatch?.actionLog)console.info(JSON.stringify({event:'ACTION_RESOLUTION',...resolution}))
            })
          dispatch?.actionLog?.(result.status,result.reason??'OK',result.ignored??[])
          const selection=fixtureSelection('')
          if(result.status==='DENIED')throw Error('INVALID_ACTION')
          if(result.status==='ANSWER'&&result.tool==='search_rooms'&&!parent){
            decision={policy:{status:'ANSWER',summary:'',tool:'search_rooms'},selection:{...selection,compare:!!result.pair},pair:result.pair}
          }else if(result.status!=='REFUSED'){
            const d=result.draft
            const summary=result.question??'Bạn kiểm tra lại tiêu chí trước khi tiếp tục nhé.'
            decision={policy:{status:'NEEDS_INPUT',summary},selection}
            if(d&&(result.reason==='CONFIRM'||result.unitReview)&&!parent){
              decision.slots={until:new Date(now+300000).toISOString(),guests:d.guests,amount:d.amountVnd,unit:d.unit,
                preferences:d.preference?[d.preference.toLowerCase()]:undefined,needsDates:false}
            }
          }
        }else{
        let diagnosis:Parameters<import('./assistant-intent.js').Diagnose>|undefined
        decision=authorize(proposal,b.text,c,parent,bound,today,independent,source,(...args)=>{diagnosis=args})
        if(diagnosis)dispatch?.diagnose?.(...diagnosis)
        else dispatch?.diagnose?.(decision.slots||decision.policy.change?'REVIEW':
          decision.policy.tool==='search_rooms'?'SEARCH_ALLOWED':decision.policy.status==='NEEDS_INPUT'?
          (proposal.intent==='COMPARE'?'REFERENCE':'CONSTRAINT'):'OTHER')
        }
        pair=decision.pair
        if(actionMode&&b.resultSetId)referencedSet=b.resultSetId
        if(decision.selected||decision.pair){
          referencedSet=setId
          if(actionMode)originTurn=latest?.id
        }
      }
      ;({policy,selection,selected}=decision)
      if(decision.slots)flow={kind:'search',slots:decision.slots}
    }else{
      policy=plan(b.text,c)
      selection=fixtureSelection(normalize(b.text))
      flow=independent?searchSlots(b.text,c,policy,parent,!!(linked&&(prior.resultSetId||prior.displayV1?.result))):undefined
    }
    if(!semantic&&flow?.kind==='search'){
      const request=semanticInput(b.text,c,parent)
      const output=await this.model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'))
      if(!matchesSemantic(semanticSchema,output))throw Error('INVALID_SEMANTIC_SCHEMA')
      if(!acceptSemantic(output,flow.slots))flow={kind:'uncertain',summary:'Bạn xác nhận lại nhu cầu tìm phòng nhé.'}
    }
    const denied=guardDecision(policy,flow,scope,b.text,semantic)
    if(denied){policy=denied;flow=undefined;selected=undefined}
    const slots=flow?.kind==='search'?flow.slots:independent&&policy.amount&&!policy.resume&&c.guests?
      {amount:policy.amount,guests:c.guests,needsDates:!c.checkIn||!c.checkOut,until:new Date(Date.now()+300000).toISOString()}:undefined
    if(flow){
      delete policy.change
      delete policy.tool
      delete policy.amount
      delete policy.resume
      delete policy.slots
      policy.status='NEEDS_INPUT'
      if(flow.kind==='uncertain')policy.summary=flow.summary
      else{
        const info=flow.slots
        policy.resume=info.needsDates?'dates':'unit'
        const hint=info.needsDates?'Chọn ngày nhận và trả phòng.':info.amount&&!info.unit?
          'Bạn muốn tính ngân sách mỗi đêm hay toàn kỳ?':'Kiểm tra tiêu chí trước khi tìm phòng.'
        const nights=(Date.parse(info.departure??c.checkOut)-Date.parse(info.arrival??c.checkIn))/86400000
        const nightly=info.unit==='NIGHT'
        const amount=info.amount?info.amount.toLocaleString('vi-VN')+' ₫'+(nightly?'/đêm':''):''
        const total=nightly&&info.amount&&!info.needsDates&&Number.isInteger(nights)&&nights>0?
          (info.amount*nights).toLocaleString('vi-VN')+' ₫ toàn kỳ':''
        policy.summary=[info.guests?info.guests+' khách':'',info.preferences?.includes('desk')?'Ưu tiên bàn làm việc':info.preferences?.includes('wifi')?'Ưu tiên Wi-Fi':'',amount,actionMode&&nightly?'× '+nights+' đêm':'',total,hint].filter(Boolean).join(' · ')
        if(info.amount&&!info.unit&&!info.needsDates)policy.amount=info.amount
      }
    }
    if((scope.stayId||scope.bookingId)&&policy.change&&(!policy.change.sort||scope.bookingId)){
      policy.status='NEEDS_INPUT'
      policy.summary=scope.bookingId?'Đặt phòng chỉ cho phép xem. Hãy chuyển sang nhu cầu đang tìm.':'Hãy sửa kỳ đã lưu trong Tài khoản hoặc chuyển sang nhu cầu đang tìm để đổi tiêu chí.'
      delete policy.change
    }
    const offers:{name:string,args:Record<string,string>}[]=[]
    const roomTool=['get_room_details','prepare_booking_draft','get_quote'].includes(policy.tool??'')
    if(!semantic&&policy.tool==='get_my_booking'){
      if(scope.bookingId)offers.push({name:policy.tool,args:{bookingId:scope.bookingId}})
    }else if(!semantic&&roomTool&&!scope.bookingId){
      if(!await phase('RETRIEVING'))return
      const candidates=await this.db.roomType.findMany({where:{active:true,hotel:{locationId:c.locationId}},select:{id:true,name:true},orderBy:{id:'asc'},take:100})
      const named=candidates.filter(x=>selection.names.includes(normalize(x.name)))
      const match=named.length===1?named[0]:!named.length&&selection.here?candidates.find(x=>x.id===scope.roomId):null
      if(match)offers.push({name:policy.tool!,args:{roomId:match.id}})
    }else if(!semantic&&policy.tool&&(policy.tool==='get_weather'||!scope.bookingId)){
      offers.push({name:policy.tool,args:{}})
      if(policy.tool==='search_rooms'&&selection.weather)offers.push({name:'get_weather',args:{}})
      if(policy.tool==='get_weather'&&selection.search&&!scope.bookingId)offers.push({name:'search_rooms',args:{}})
    }
    const intent={...policy}
    const invoke=!semantic&&!!(policy.tool||policy.change)
    if(invoke){
      const rows=await this.db.conversationTurn.findMany({where:{contextId,ownerId,contextRevision:revision,state:'COMPLETED',expiresAt:{gt:new Date()}},
        orderBy:{createdAt:'desc'},take:4,select:{validatedResponse:true}})
      const recent=rows.map(({validatedResponse:r}:any)=>({status:r?.status,summary:r?.summary?.slice(0,100),refs:r?.evidenceRefs?.slice(0,2)}))
      const binding=b.resultSetId?await this.db.resultSet.findFirst({where:{id:b.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}},select:{roomIds:true}}):null
      const request={criteria:c,orderedRoomIds:Array.isArray(binding?.roomIds)?binding.roomIds.filter((v):v is string=>typeof v==="string").slice(0,20):[],text:b.text.replace(/\S+@\S+|\b\d{9,}\b/g,'[ẩn]'),recent,offers}
      const output=await this.model.call('planner',id,ownerId,revision,request,()=>phase('PLANNING'))
      const read=checkRead(output,request,policy)
      intent.tool=read?.name as typeof policy.tool
      selected=read?.args.roomId
      intent.change=output.change??undefined
      if(policy.tool&&!read){
        intent.status='NEEDS_INPUT'
        intent.summary=scope.bookingId?'Hãy chọn nhu cầu đang tìm để tìm phòng khác.':policy.tool==='get_my_booking'?'Bạn chọn đặt phòng cần xem trong phần đổi ngữ cảnh nhé.':'Bạn muốn xem phòng nào? Hãy cho mình tên phòng.'
      }
    }
    const out:any={turnId:id,contextRevision:revision,status:intent.status,summary:intent.summary,evidenceRefs:[],roomCards:[],
      resultSetId:null,proposedPatch:null,actions:[],warnings:[],evidence:[]}
    function evidence(kind:string,resourceId:string,version:number|null,excerpt:string,observedAt=new Date().toISOString()){
      const key=randomUUID()
      out.evidenceRefs.push(key)
      out.evidence.push({id:key,kind,resourceId,version,excerpt,observedAt})
    }
    const action=(type:string,resourceId:string|null,label:string)=>out.actions.push({type,resourceId,label})
    function clarify(summary:string){out.status='NEEDS_INPUT';out.summary=summary}
    if(intent.change){
      const criteria={...c,...intent.change}
      if(scope.bookingId||!matches(schemas.Criteria,criteria))clarify('Hãy mở Tìm phòng để chỉnh nhu cầu riêng.')
      else out.proposedPatch={proposalId:randomUUID(),baseRevision:revision,criteria,source:'CHAT',requiresConfirmation:!(intent.change.sort==='PRICE_ASC'&&Object.keys(intent.change).length===1&&explicitPriceSort(b.text))}
    }
    if(intent.tool){
      if(!await phase('RETRIEVING'))return
      if(intent.tool==='get_my_booking'){
        const booking=scope.bookingId&&await this.db.booking.findFirst({where:{ownerId,id:scope.bookingId}})
        if(!booking)clarify('Bạn chọn đặt phòng cần xem trong phần đổi ngữ cảnh nhé.')
        else{
          const labels:Record<string,string>={CONFIRMED:'Đã xác nhận',PENDING:'Đang chờ xác nhận',REJECTED:'Đã từ chối',CANCELLED:'Đã hủy'}
          out.summary=(labels[booking.status]??'Kiểm tra trạng thái')+'. Xem điều kiện hủy trong chi tiết. Mình chưa thay đổi đặt phòng.'
          evidence('BOOKING',booking.id,booking.version,booking.status)
          action('OPEN_BOOKING',booking.id,'Chi tiết đặt phòng')
        }
      }else if(intent.tool==='get_weather'){
        const w=await this.weather.get({locationId:c.locationId,checkIn:c.checkIn,checkOut:c.checkOut,contextRevision:String(revision)})
        if(!w.fetchedAt||!w.days.length){out.status='DEGRADED';out.summary='Chưa có dự báo cho kỳ này.'}
        else{
          out.summary=(w.status==='STALE'?'Dự báo cũ. ':'')+'Có dự báo '+w.days.length+'/'+(w.days.length+w.missingDates.length)+' ngày, tính cả ngày trả phòng.'
          if(w.missingDates.length){
            const missing=w.missingDates.slice(0,5).map(date=>date.split('-').reverse().join('/'))
            out.summary+=' Chưa có dự báo cho '+missing.join(', ')+(w.missingDates.length>5?' và '+(w.missingDates.length-5)+' ngày khác':'')+'.'
          }
          const peak=w.days.filter(d=>d.rainProbabilityPct!==null).sort((a,b)=>b.rainProbabilityPct!-a.rainProbabilityPct!)[0]
          if(peak)out.summary+=' Trong các ngày có số liệu, '+peak.date.split('-').reverse().slice(0,2).join('/')+' có khả năng mưa cao nhất ('+peak.rainProbabilityPct+'%).'
          evidence('WEATHER',c.locationId,null,w.days.slice(0,16).map(d=>d.date+' · '+(d.rainProbabilityPct===null?'—':d.rainProbabilityPct+'%')+' · '+(d.weatherCode??'')).join('\n'),w.fetchedAt)
          out.warnings.push(w.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo')
          action('VIEW_WEATHER',c.locationId,'Xem thời tiết đầy đủ')
        }
      }else{
        const preview=['get_quote','prepare_booking_draft'].includes(intent.tool)
        const sourceId=referencedSet??b.resultSetId
        const set=sourceId&&await this.db.resultSet.findFirst({where:{id:sourceId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
        const requested=pair??(selected?[selected]:[])
        if(scope.bookingId)clarify('Để tìm phòng khác, hãy đổi sang nhu cầu đang tìm.')
        else if(sourceId&&(!set||!requested.every(id=>Array.isArray(set.roomIds)&&set.roomIds.includes(id))))clarify('Danh sách đã thay đổi. Bạn tìm lại rồi chọn phòng nhé.')
        else{
          if(!await phase('RETRIEVING'))return
          const result=await this.catalog.context(req,contextId,{expectedRevision:revision,limit:20,cursor:null}) as {data:{items:Awaited<ReturnType<typeof rank>>,resultSetId:string}}
          const named=result.data.items.filter(x=>selection.names.includes(normalize(x.room.name)))
          const bound=result.data.items.filter(x=>x.room.id===scope.roomId||set?.roomIds.length===1&&x.room.id===set.roomIds[0])
          const items=pair?pair.flatMap(id=>result.data.items.filter(x=>x.room.id===id)):
            selected?result.data.items.filter(x=>x.room.id===selected):
            named.length?named:intent.tool==='search_rooms'?result.data.items:bound.filter(()=>selection.here)
          if(pair&&items.length!==2)clarify('Một trong hai phòng không còn trong kết quả. Bạn tìm lại rồi chọn hai phòng nhé.')
          else if(selected&&set&&(!Array.isArray(set.roomIds)||!set.roomIds.includes(selected)))clarify('Danh sách đã thay đổi. Hãy tìm lại và chọn phòng theo tên.')
          else if((preview||intent.tool==='get_room_details')&&items.length!==1)clarify('Bạn muốn xem phòng nào? Hãy cho mình tên phòng.')
          else if(!items.length)clarify('Chưa tìm thấy phòng phù hợp. Bạn có muốn điều chỉnh tiêu chí?')
          else{
            out.resultSetId=result.data.resultSetId
            const {limit}=selection
            out.roomCards=items.slice(0,limit)
            out.summary=preview?'Giá tham khảo toàn kỳ. Chưa giữ phòng, bạn cần xem và xác nhận báo giá.':'Các phòng phù hợp với nhu cầu hiện tại. Giá toàn kỳ đã gồm thuế, phí.'
            const first=items[0].room
            const desk=(room:typeof first)=>room.attributes.find(a=>a.attribute==='desk'&&a.provenance==='CATALOG_VERIFIED')?.value
            const wifi=first.attributes.find(a=>a.attribute==='wifi'&&a.provenance==='CATALOG_VERIFIED')?.value
            if(!preview&&intent.tool==='get_room_details'){
              const facts:string[]=[]
              if(selection.desk)facts.push(desk(first)==null?'chưa xác nhận bàn làm việc':desk(first)?'có bàn làm việc':'không có bàn làm việc')
              if(selection.wifi)facts.push(wifi==null?'chưa xác nhận Wi-Fi':wifi?'có Wi-Fi':'không có Wi-Fi')
              if(facts.length)out.summary='Theo danh mục, phòng này '+facts.join(' và ')+'.'
              if(selection.policy){
                const rule=first.policy
                if(/https?:|[<>]|ignore|prompt|bo qua/i.test(rule.summary))throw Error('UNSAFE_POLICY')
                out.summary=rule.summary.slice(0,500)
                evidence('POLICY',first.id,rule.version,out.summary)
              }
            }
            if(selection.prefer&&c.sort!=='PRICE_ASC'){
              out.roomCards=[...items].sort((a,b)=>Number(desk(b.room)===true)-Number(desk(a.room)===true)).slice(0,limit)
              out.summary='Ưu tiên phòng có bàn làm việc đã xác nhận. Các tiêu chí tìm kiếm vẫn giữ nguyên.'
            }
            if(!preview&&(selection.compare||named.length===2)&&items.length>1){
              const preferred=items.slice(0,2).find(x=>desk(x.room))
              if(items.slice(0,2).some(x=>/https?:|[<>]|ignore|prompt|bo qua/i.test(normalize(x.room.policy.summary))))throw Error('UNSAFE_POLICY')
              for(const x of items.slice(0,2))evidence('POLICY',x.room.id,x.room.policy.version,x.room.policy.summary.slice(0,300))
              out.roomCards=items.slice(0,2)
              out.summary=preferred?'Nếu cần bàn làm việc, em gợi ý '+preferred.room.name+' theo thông tin đã xác nhận.':'So sánh giá toàn kỳ và các tiện nghi đã xác nhận dưới đây.'
            }
            for(const card of out.roomCards){
              if([card.hotelName,card.room.name,card.room.policy.summary].some(v=>privateText(v)||/bo qua/i.test(normalize(v))))throw Error('UNSAFE_DATA')
              evidence(preview?'PRICE_PREVIEW':'CATALOG',card.room.id,card.room.version,card.price.totalVnd+' ₫ · Toàn kỳ')
              if(!preview)action('OPEN_ROOM',card.room.id,'Chi tiết')
              action('REVIEW_QUOTE',card.room.id,'Xem báo giá')
            }
          }
        }
      }
    }
    if(out.status==='NEEDS_INPUT'&&!scope.bookingId&&!scope.stayId){
      if(policy.resume)action('EDIT_SEARCH',id,'Xác nhận và tiếp tục')
      if(policy.amount){
        const days=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
        if(policy.resume!=='dates')action('EDIT_SEARCH',id,'Toàn kỳ · '+policy.amount+' VND')
        if(!Number.isInteger(days)||days<=0||policy.resume==='dates')action('EDIT_SEARCH',id,'Mỗi đêm · '+policy.amount+' VND/đêm')
        else if(days*policy.amount<=2147483647)action('EDIT_SEARCH',id,'Mỗi đêm · '+days+' đêm · '+days*policy.amount+' VND')
      }
    }
    if(intent.tool&&intent.summary&&out.summary!==intent.summary)out.summary=intent.summary+out.summary
    if(!await phase('COMPOSING'))return
    const safe=JSON.parse(JSON.stringify(out))
    if(!await phase('VALIDATING'))return
    if(semantic&&safe.roomCards.length&&intent.tool==='search_rooms'){
      const cards=candidateFacts(safe.roomCards)
      const validateFacts=async()=>{
        const current=await phase('VALIDATING')
        if(!current||!actionMode)return current
        const active=await this.db.resultSet.findFirst({where:{id:safe.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
        if(!active||!Array.isArray(active.roomIds))return
        const fresh=await rank(this.db,c)
        for(const entry of safe.roomCards){
          const match=fresh.find(item=>item.room.id===entry.room.id)
          if(!active.roomIds.includes(entry.room.id)||!match||entry.price.pricedAt!==entry.availabilityCheckedAt||
            match.room.version!==entry.room.version||!isDeepStrictEqual(match.room.attributes,entry.room.attributes)||!isDeepStrictEqual(match.price.nights,entry.price.nights)||
            match.price.totalVnd!==entry.price.totalVnd)return
        }
        return current
      }
      let answer:unknown
      try{
        answer=await this.model.call('final',id,ownerId,revision,{version:'compose-context-v3',cards},validateFacts,dispatch)
      }catch(error){
        if(!actionMode||!(error instanceof ComposerUnavailable))throw error
      }
      try{
        const reasons=compose(answer,cards)
        if(reasons)safe.summary+=' '+reasons
      }catch(error){
        if(!actionMode)throw error
        // The catalog summary is server-generated. All publication guards below still apply.
        safe.warnings.push('Đang hiển thị dữ liệu phòng đã xác minh.')
      }
    }
    if(invoke){
      try{
        const answer=await this.model.call('final',id,ownerId,revision,{facts:projection(safe,intent.change)},()=>phase('VALIDATING'))
        safe.summary=answer.summary
        safe.evidenceRefs=answer.evidenceRefs
      }catch(error){
        // Only a known Composer outage can preserve a verified, read-only catalog response.
        // Never recover forged output, failed permissions, quota, stale data or a proposed edit.
        const outage=error instanceof ComposerUnavailable||error instanceof Error&&error.message==='FIXTURE_FAILURE'
        if(!outage||intent.tool!=='search_rooms'||!safe.roomCards.length||safe.proposedPatch||safe.status!=='ANSWER')throw error
        if(!await phase('VALIDATING'))return
        const fresh=await rank(this.db,c)
        // Signed URL expiry is generated on each read. Compare image identity and version instead.
        const stable=(room:typeof fresh[number]['room'])=>({...room,images:room.images.map(({urlExpiresAt,...image})=>image)})
        for(const card of safe.roomCards){
          const match=fresh.find(item=>item.room.id===card.room.id)
          if(!match||!isDeepStrictEqual(stable(card.room),stable(match.room))||!isDeepStrictEqual(card.price.nights,match.price.nights)||
            card.price.totalVnd!==match.price.totalVnd||card.hotelName!==match.hotelName)throw Error('STALE_ROOM')
        }
        safe.warnings.push('Đang hiển thị dữ liệu phòng đã xác minh.')
      }
    }
    if(independent&&(safe.resultSetId||safe.proposedPatch||safe.status==='NEEDS_INPUT')){
      safe.displayV1={criteria:c,resume:!!policy.resume||!!policy.change&&selection.search,
        ...(slots?{slots,...(slots.guests?{guests:slots.guests}:{})}:policy.slots??{})}
    }
    await phase('DONE',async tx=>{
      for(const source of new Set(actionMode?[b.parentTurnId,originTurn].filter(Boolean):[])){
        const origin=await tx.conversationTurn.findFirst({where:{id:source,ownerId,contextId,state:'COMPLETED',expiresAt:{gt:new Date()},createdAt:{gt:new Date(Date.now()-300000)}}})
        if(!origin)throw Error('STALE_PARENT')
      }
      if(safe.evidence.some((e:any)=>e.kind==='BOOKING'&&e.resourceId!==scope.bookingId))throw Error('STALE_BOOKING')
      for(const e of safe.evidence){
        if(e.kind==='BOOKING'&&!await tx.booking.count({where:{id:e.resourceId,ownerId,version:e.version}}))throw Error('STALE_BOOKING')
        if(['PRICE_PREVIEW','CATALOG','POLICY'].includes(e.kind)&&!await tx.roomType.count({where:{id:e.resourceId,active:true,...(e.kind==='POLICY'?{policyVersion:e.version}:{version:e.version})}}))throw Error('STALE_ROOM')
      }
      if(actionMode&&b.resultSetId&&referencedSet!==b.resultSetId&&safe.roomCards.length){
        const browse=await tx.resultSet.findFirst({where:{id:b.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
        const ids=browse?.roomIds
        if(!Array.isArray(ids)||safe.roomCards.some((card:any)=>!ids.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
      }
      if(referencedSet&&safe.roomCards.length){
        const origin=await tx.resultSet.findFirst({where:{id:referencedSet,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
        const members=origin?.roomIds
        if(!Array.isArray(members)||safe.roomCards.some((card:any)=>!members.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
      }
      if(safe.resultSetId){
        const current=await tx.resultSet.findFirst({where:{id:safe.resultSetId,ownerId,contextId,contextRevision:revision,expiresAt:{gt:new Date()}}})
        const ordered=current?.roomIds
        if(!Array.isArray(ordered)||safe.roomCards.some((card:any)=>!ordered.includes(card.room.id)))throw Error('RESULT_SET_EXPIRED')
      }
      const patch=safe.proposedPatch
      if(patch)await tx.contextProposal.create({data:{id:patch.proposalId,contextId,ownerId,baseRevision:revision,criteria:patch.criteria,
        source:'CHAT',expiresAt:new Date(Date.now()+300000)}})
      for(const e of safe.evidence){
        const {version,...rest}=e
        await tx.evidence.create({data:{...rest,turnId:id,resourceVersion:version}})
      }
      const result=await tx.conversationTurn.updateMany({where:{id,...processing,leaseUntil:{gt:new Date()}},
        data:{...(!semantic&&flow?.kind==='search'?{promptVersion:'lodging-v2'}:{}),validatedResponse:safe,state:'COMPLETED',stage:'DONE'}})
      if(!result.count)throw Error('expired')
    })
  }
}
