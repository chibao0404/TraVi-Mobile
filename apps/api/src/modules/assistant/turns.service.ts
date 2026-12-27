import {Injectable} from '@nestjs/common'
import {Prisma,PrismaClient} from '@prisma/client'
import {fail,missing} from '../../core/http.js'
import type {Tx} from '../../core/transaction.js'
import {clickAd} from '../ads/ads.service.js'
import {detached,lockAdmission as lock,occupied} from './model/admission.js'
import {fixtureMode} from './model/local-model.js'
import {FixtureModel} from './model/model-gateway.js'
import {day,dto,expire,fields,hash,permitted,processing,type Session,type TurnRequest} from './turn.store.js'
import {TurnWorkflow} from './workflow/turn-workflow.js'

/** Messages one account may send. Raised by the owner for the demo on 26/12/2026. */
const perMinute=20,perDay=300
@Injectable()
export class TurnsService{
  private timer?:ReturnType<typeof setInterval>
  constructor(private readonly db:PrismaClient,private readonly model:FixtureModel,private readonly workflow:TurnWorkflow){}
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
  /** Stores the message and answers at once. The workflow then runs in the background and the app polls. */
  async create(req:Session,b:TurnRequest){
    const {turnId:id,contextId}=b,ownerId=req.user.id,requestHash=hash(b)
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
      if(await tx.mediaRequest.count({where:processing})+await tx.conversationTurn.count({where:processing})+await detached(tx)>=2||fixtureMode()==='limited'||await recent(60000)>=perMinute||await recent(day)>=perDay)fail(429,'RATE_LIMITED')
      const view=await tx.conversationTurn.create({select:fields,data:{id,ownerId,contextId,requestHash,contextRevision:ctx.revision,
        userText:b.text,state:'PROCESSING',stage:'RECEIVED',expiresAt:new Date(Date.now()+7*day),
        leaseUntil:new Date(Date.now()+35000),modelId:dispatch?'mock':'fixture',promptVersion:dispatch?.fixtureVersion??(dispatch?'intent-v4':'text-planner-v1'),schemaVersion:'text-final-v1'}})
      return {view,fresh:true}
    })
    if(receipt.fresh)setImmediate(()=>void this.workflow.start(req,b,dispatch))
    return dto(receipt.view)
  }
  async get(ownerId:string,id:string){
    const row=await this.db.conversationTurn.findFirst({where:{id,ownerId,userText:{not:null},expiresAt:{gt:new Date()}},select:fields})
    if(!row)return missing()
    const patch=(row.validatedResponse as any)?.proposedPatch
    const proof=patch?await this.db.contextProposal.findFirst({where:{id:patch.proposalId,contextId:row.contextId,ownerId}}):null
    return (await this.asked([dto(row,proof?.appliedRevision)],ownerId))[0]
  }
  async history(ownerId:string,contextId:string,limit:number,cursor?:string){
    if(!await this.db.searchContext.count({where:{id:contextId,ownerId}}))return missing()
    const where={ownerId,contextId,userText:{not:null},expiresAt:{gt:new Date()}}
    if(cursor&&!await this.db.conversationTurn.count({where:{...where,id:cursor}}))return missing()
    const rows=await this.db.conversationTurn.findMany({where,select:fields,orderBy:[{createdAt:'desc'},{id:'desc'}],
      take:limit+1,...(cursor?{cursor:{id:cursor},skip:1}:{})})
    const proposalOf=(row:{validatedResponse:unknown})=>(row.validatedResponse as any)?.proposedPatch?.proposalId
    const proposals=rows.map(proposalOf).filter(Boolean)
    const revisions=proposals.length?await this.db.contextProposal.findMany({where:{ownerId,contextId,id:{in:proposals}},select:{id:true,appliedRevision:true}}):[]
    const items=rows.slice(0,limit).map(x=>dto(x,revisions.find(r=>r.id===proposalOf(x))?.appliedRevision))
    return {items:await this.asked(items,ownerId),nextCursor:rows.length>limit?rows[limit-1].id:null}
  }
  /** Adds the needs each answer was searched with, so an older hotel still opens with its own dates and guests. */
  private async asked<T extends {response?:any}>(turns:T[],ownerId:string){
    const ids=turns.flatMap(t=>t.response?.resultSetId??[])
    const sets=ids.length?await this.db.resultSet.findMany({where:{id:{in:ids},ownerId},select:{id:true,criteria:true}}):[]
    return turns.map(t=>{
      const criteria=sets.find(s=>s.id===t.response?.resultSetId)?.criteria
      return criteria?{...t,criteria}:t
    })
  }
  async cancel(ownerId:string,id:string){
    await this.db.$transaction(async tx=>{
      await lock(tx)
      const where={id,ownerId,userText:{not:null}}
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
  }
  click(ownerId:string,id:string,campaignId:string){return this.db.$transaction(tx=>clickAd(tx,ownerId,id,campaignId))}
  /** Clears what was said. The turns stay as empty rows, so usage counting stays right. */
  async erase(ownerId:string,contextId:string){
    await this.db.$transaction(async tx=>{
      await lock(tx)
      if(!await tx.searchContext.count({where:{id:contextId,ownerId}}))return missing()
      const where={ownerId,contextId}
      await tx.evidence.deleteMany({where:{conversationTurn:where}})
      await tx.contextProposal.deleteMany({where:{...where,source:'CHAT'}})
      await tx.conversationTurn.updateMany({where,data:{state:'CANCELLED',stage:'DONE',userText:null,validatedResponse:Prisma.DbNull}})
    })
  }
}
