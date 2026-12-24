import {isDeepStrictEqual} from 'node:util'
import { Body, type CanActivate, Controller, Delete, Get, Headers, HttpException, Injectable, Param, Patch, Post, Req, UseGuards, type ExecutionContext } from '@nestjs/common'
import { PrismaClient, type Prisma } from '@prisma/client'
import { initializeApp, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'

const local = createRequire(import.meta.url)
export const schemas = local('../../../packages/contracts/spec/openapi.json').components.schemas
export function fixtureLocation(){return local('../../../packages/test-fixtures/data/Seed_Data.json').idMap['DL-DEMO']}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function fail(status:number, code:string,field?:string):never {
  throw new HttpException({requestId:randomUUID(),error:{code,message:'Không thể xử lý yêu cầu.',
    retryable:status===503,retryAfterMs:null,fieldErrors:field?[{field,message:'Giá trị không hợp lệ.'}]:[]}},status)
}
function invalid():never {return fail(400,'INVALID_INPUT')}
function missing():never {return fail(404,'NOT_FOUND')}
export function envelope(data:unknown,version:number|null=null){
  return {requestId:randomUUID(),data,version,sourceTime:new Date().toISOString()}
}

// Only the schema keywords used by ContextCreate, ContextUpdate and DetachRequest.
export function matches(rule:any, value:any):boolean {
  if(rule.$ref)return matches(schemas[rule.$ref.split('/').pop()],value)
  if(rule.anyOf)return rule.anyOf.some((r:unknown)=>matches(r,value))
  switch(rule.type){
    case 'null':return value===null
    case 'object':return !!value && typeof value==='object' && !Array.isArray(value)
      && Object.keys(value).every(k=>Object.hasOwn(rule.properties,k))
      && rule.required.every((k:string)=>Object.hasOwn(value,k)&&matches(rule.properties[k],value[k]))
    case 'array':return Array.isArray(value)&&value.length<=rule.maxItems&&value.every(v=>matches(rule.items,v))
    case 'integer':return Number.isSafeInteger(value)&&value>=rule.minimum&&value<=rule.maximum
    case 'boolean':return typeof value==='boolean'
    case 'string':
      if(typeof value!=='string')return false
      if(rule.format==='uuid')return uuid.test(value)
      if(rule.format==='date')return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))
        && new Date(value).toISOString().startsWith(value)
      return rule.enum?.includes(value)===true
    default:return false
  }
}
type User={id:string,kind:string,email:string|null}
type Session={user:User}
@Injectable()
export class Identity {
  constructor(private readonly db:PrismaClient){}
  async verify(header?:string):Promise<User & {expiresAt:number}>{
    const token=header?.match(/^Bearer (\S+)$/i)?.[1]
    if(!token) return fail(401,'AUTH_REQUIRED')
    if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')return fail(503,'SERVICE_UNAVAILABLE')
    const app=getApps().find(x=>x.name==='sl01')??initializeApp({projectId:'demo-ie307-sl00'},'sl01')
    const auth=getAuth(app)
    const claims=await auth.verifyIdToken(token,true).catch(()=>fail(401,'AUTH_REQUIRED'))
    const record=await auth.getUser(claims.uid).catch(()=>fail(401,'AUTH_REQUIRED'))
    const password=record.providerData.some(p=>p.providerId==='password')
    const provider=claims.firebase.sign_in_provider
    if(record.disabled || !(provider==='password'&&password || provider==='anonymous'&&!password))return fail(401,'AUTH_REQUIRED')
    const profile={kind:password?'REGISTERED':'GUEST',email:password?record.email??null:null}
    const principal=await this.db.appUser.upsert({where:{firebaseUid:claims.uid},update:profile,
      create:{...profile,id:randomUUID(),firebaseUid:claims.uid},select:{id:true,kind:true,email:true}})
    return {...principal,expiresAt:claims.exp*1000}
  }
}
@Injectable()
export class Guard implements CanActivate {
  constructor(private readonly identity:Identity){}
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest()
    const {expiresAt,...user}=await this.identity.verify(req.headers.authorization)
    req.authExpiry=expiresAt
    req.user=user
    return true
  }
}
export const identityProviders=[Identity,Guard]
const view={expiresAt:true,id:true,revision:true,criteria:true,scope:true,updatedAt:true}
const visible=(ownerId:string,id:string)=>{
  if(!uuid.test(id))invalid()
  return {id,ownerId,expiresAt:{gt:new Date()}}
}
async function validate(tx:Prisma.TransactionClient,ownerId:string,b:any,update:boolean){
  if(!matches(update?schemas.ContextUpdate:schemas.ContextCreate,b))invalid()
  if(update&&!(b.source==='FORM'&&b.proposalId===null||b.source==='CHAT_CONFIRMED'&&b.proposalId!==null))invalid()
  if(update&&Object.hasOwn(b,'continuationTurnId')&&(typeof b.continuationTurnId!=='string'||!uuid.test(b.continuationTurnId)))invalid()
  if(update&&Object.hasOwn(b,'budgetUnit')&&(!b.continuationTurnId||!['NIGHT','TOTAL'].includes(b.budgetUnit)))invalid()
  const c=b.criteria,s=b.scope
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  if(c.checkIn&&c.checkIn<today)invalid()
  const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
  if(c.checkIn&&c.checkOut&&(nights<1||nights>366))invalid()
  if(c.preferences.some((p:any)=>!p.value&&c.mandatory.includes(p.attribute)))invalid()
  if(new Set(c.mandatory).size!==c.mandatory.length ||
    new Set(c.preferences.map((p:any)=>p.attribute)).size!==c.preferences.length ||
    c.preferences.some((p:any)=>p.source!=='FORM'||p.analysisId!==null))invalid()
  if(c.locationId&&c.locationId!==fixtureLocation()&&!await tx.location.count({where:{id:c.locationId}}))missing()
  if(s.stayId&&!await tx.stay.count({where:{id:s.stayId,ownerId,deletedAt:null}}))missing()
  if(s.bookingId){
    const booking=await tx.booking.findFirst({where:{id:s.bookingId,ownerId,criteriaSnapshot:{equals:c}}})
    if(!booking||s.stayId&&booking.stayId!==s.stayId||s.roomId&&booking.roomId!==s.roomId)missing()
  }
  if(s.roomId&&!await tx.roomType.count({where:{id:s.roomId}}))missing()
  if(!!s.imageId!==!!s.imageVersion||s.imageId&&!s.roomId)invalid()
  if(s.imageId&&!await tx.roomImage.count({where:{id:s.imageId,roomId:s.roomId,version:s.imageVersion,active:true}}))missing()
  return {criteria:c,scope:s}
}

@Controller('api/v1')
export class IdentityController {
  constructor(private readonly db:PrismaClient,private readonly identity:Identity){}
  @Get('me') @UseGuards(Guard)
  me(@Req() req:Session){return envelope(req.user)}

  @Post('contexts') @UseGuards(Guard)
  async create(@Req() {user}:Session,@Body() body:unknown){
    const row=await this.db.$transaction(async tx=>{
      const fields=await validate(tx,user.id,body,false)
      return tx.searchContext.create({data:{...fields,id:randomUUID(),ownerId:user.id,
        expiresAt:new Date(Date.now()+86400000)},select:view})
    })
    return envelope(row,row.revision)
  }
  @Get('contexts/:id') @UseGuards(Guard)
  async get(@Req() {user}:Session,@Param('id') id:string){
    const row=await this.db.searchContext.findFirst({where:visible(user.id,id),select:view})
    return row?envelope(row,row.revision):missing()
  }
  @Patch('contexts/:id') @UseGuards(Guard)
  async patch(@Req() {user}:Session,@Param('id') id:string,@Body() body:any){
    const where=visible(user.id,id)
    return this.db.$transaction(async tx=>{
      const fields=await validate(tx,user.id,body,true)
      const [current]=await tx.$queryRaw<{revision:number,same:boolean}[]>`SELECT revision,
        criteria=${JSON.stringify(fields.criteria)}::jsonb AND scope=${JSON.stringify(fields.scope)}::jsonb AS same
        FROM search_context WHERE id=${id}::uuid AND owner_id=${user.id}::uuid AND expires_at>now() FOR UPDATE`
      if(!current)missing()
      if(!await tx.searchContext.count({where:visible(user.id,id)}))missing()
      if(current.revision!==body.expectedRevision)fail(409,'CONTEXT_STALE')
      if(body.source==='CHAT_CONFIRMED'){
        if(fields.scope.bookingId)invalid()
        const sameScope=await tx.searchContext.count({where:{...where,scope:{equals:fields.scope}}})
        if(!sameScope)fail(409,'CONTEXT_STALE')
        const applied=await tx.contextProposal.updateMany({where:{id:body.proposalId,ownerId:user.id,contextId:id,
          source:'CHAT',baseRevision:current.revision,appliedRevision:null,expiresAt:{gt:new Date()},
          criteria:{equals:fields.criteria}},data:{appliedRevision:current.revision+(current.same?0:1)}})
        if(!applied.count)fail(409,'CONTEXT_STALE')
      }
      if(body.continuationTurnId){
        const context=await tx.searchContext.findFirst({where})
        if(!context||fields.scope.bookingId||fields.scope.stayId||!isDeepStrictEqual(context.scope,fields.scope))invalid()
        const turn=await latestContinuation(tx,user.id,id,body.continuationTurnId)
        const answer=turn.validatedResponse as any
        const display=answer.displayV1
        if((turn.promptVersion==='action_v1'&&!display.resume)||turn.contextRevision!==current.revision||display.ackRevision||!isDeepStrictEqual(context.criteria,display.criteria))
          fail(409,'CONTEXT_STALE')
        if(body.source==='CHAT_CONFIRMED'){
          if(answer.proposedPatch?.proposalId!==body.proposalId)invalid()
        }else{
          if(answer.status!=='NEEDS_INPUT'||answer.proposedPatch)invalid()
          const {checkIn,checkOut,budgetTotalVnd,guests,...preserve}=fields.criteria as any
          const slots=display.slots
          if(body.budgetUnit&&!slots?.amount)invalid()
          if(slots){
            const old=display.criteria
            const expected=old.preferences.slice()
            for(const attribute of slots.preferences??[]){
              if(!expected.some((p:any)=>p.attribute===attribute))expected.push({attribute,value:true,source:'FORM',analysisId:null})
            }
            if(!isDeepStrictEqual(expected,preserve.preferences))invalid()
            preserve.preferences=old.preferences
            if(!checkIn||!checkOut||guests!==(slots.guests??old.guests))invalid()
            if(!slots.needsDates&&(checkIn!==(slots.arrival??old.checkIn)||checkOut!==(slots.departure??old.checkOut)))invalid()
            if(slots.amount){
              const unit=slots.unit??body.budgetUnit
              if(!unit||body.budgetUnit&&unit!==body.budgetUnit)invalid()
              const nights=(Date.parse(checkOut)-Date.parse(checkIn))/86400000
              if(budgetTotalVnd!==slots.amount*(unit==='NIGHT'?nights:1))invalid()
            }else if(budgetTotalVnd!==old.budgetTotalVnd)invalid()
          }
          if(!isDeepStrictEqual({...preserve,checkIn:display.criteria.checkIn,checkOut:display.criteria.checkOut,
              budgetTotalVnd:display.criteria.budgetTotalVnd,guests:display.criteria.guests},display.criteria))invalid()
          if(display.guests&&guests!==display.guests)invalid()
        }
        const receipt={...display,...(display.slots?.amount&&body.budgetUnit?{slots:{...display.slots,unit:body.budgetUnit}}:{}),confirmedAt:new Date().toISOString(),ackRevision:current.revision+Number(!current.same),criteria:fields.criteria}
        const updated=await tx.conversationTurn.updateMany({where:{id:turn.id,ownerId:user.id,contextId:id,
          validatedResponse:{equals:answer},expiresAt:{gt:new Date()}},data:{validatedResponse:{...answer,displayV1:receipt}}})
        if(updated.count!==1)fail(409,'CONTEXT_STALE')
      }
      if(current.same)return envelope(await tx.searchContext.findUniqueOrThrow({where:{id},select:view}),current.revision)
      const [row]=await tx.searchContext.updateManyAndReturn({where:{...where,revision:body.expectedRevision},
        data:{...fields,revision:{increment:1},updatedAt:new Date()},select:view})
      if(row)return envelope(row,row.revision)
      if(!await tx.searchContext.count({where}))missing()
      return fail(409,'CONTEXT_STALE')
    })
  }

  @Delete('devices/:id')
  async detach(@Param('id') installationId:string,@Headers('authorization') bearer:string|undefined,
    @Headers('x-device-detach-token') cap:string|undefined,@Body() body:any){
    if(!uuid.test(installationId)||!matches(schemas.DetachRequest,body)||bearer&&cap)invalid()
    const proof=cap?{detachTokenHash:createHash('sha256').update(cap).digest('hex')}:
      {ownerId:(await this.identity.verify(bearer)).id}
    const where={installationId,...proof}
    const result=await this.db.deviceBinding.updateMany({where:{...where,bindingVersion:body.bindingVersion},data:{active:false}})
    if(!result.count){
      if(!await this.db.deviceBinding.count({where}))missing()
      fail(409,'VERSION_STALE')
    }
    return envelope({ok:true})
  }
}

export async function latestContinuation(tx:Prisma.TransactionClient,ownerId:string,contextId:string,id:string){
  const turn=await tx.conversationTurn.findFirst({where:{ownerId,contextId,expiresAt:{gt:new Date()}},
    orderBy:[{createdAt:'desc'},{id:'desc'}]})
  if(!turn||turn.id!==id||turn.state!=='COMPLETED'||!turn.userText||
    Date.now()-turn.createdAt.getTime()>=300000||Date.parse((turn.validatedResponse as any)?.displayV1?.slots?.until)<=Date.now()||!(turn.validatedResponse as any)?.displayV1)
    return fail(409,'CONTEXT_STALE')
  return turn
}
