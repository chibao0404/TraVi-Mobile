import { Body, type CanActivate, Controller, Delete, Get, Headers, HttpException, Injectable, Param, Patch, Post, Req, UseGuards, type ExecutionContext } from '@nestjs/common'
import { PrismaClient, type Prisma } from '@prisma/client'
import { initializeApp, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'

const local = createRequire(import.meta.url)
export const schemas = local('../../../packages/contracts/spec/openapi.json').components.schemas
const seed = local('../../../packages/test-fixtures/data/Seed_Data.json')
const fixtureLocation = seed.idMap['DL-DEMO']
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
class Identity {
  constructor(private readonly db:PrismaClient){}
  async verify(header?:string):Promise<User>{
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
    return this.db.appUser.upsert({where:{firebaseUid:claims.uid},update:profile,
      create:{...profile,id:randomUUID(),firebaseUid:claims.uid},select:{id:true,kind:true,email:true}})
  }
}
@Injectable()
export class Guard implements CanActivate {
  constructor(private readonly identity:Identity){}
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest()
    req.user=await this.identity.verify(req.headers.authorization)
    return true
  }
}
export const identityProviders=[Identity,Guard]
const view={id:true,revision:true,criteria:true,scope:true,updatedAt:true}
const visible=(ownerId:string,id:string)=>{
  if(!uuid.test(id))invalid()
  return {id,ownerId,expiresAt:{gt:new Date()}}
}
async function validate(tx:Prisma.TransactionClient,ownerId:string,b:any,update:boolean){
  if(!matches(update?schemas.ContextUpdate:schemas.ContextCreate,b))invalid()
  if(update&&(b.source!=='FORM'||b.proposalId!==null))invalid()
  const c=b.criteria,s=b.scope
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  if(c.checkIn&&c.checkIn<today)invalid()
  const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
  if(c.checkIn&&c.checkOut&&(nights<1||nights>366))invalid()
  if(c.preferences.some((p:any)=>!p.value&&c.mandatory.includes(p.attribute)))invalid()
  if(new Set(c.mandatory).size!==c.mandatory.length ||
    new Set(c.preferences.map((p:any)=>p.attribute)).size!==c.preferences.length ||
    c.preferences.some((p:any)=>p.source!=='FORM'||p.analysisId!==null))invalid()
  if(c.locationId&&c.locationId!==fixtureLocation&&!await tx.location.count({where:{id:c.locationId}}))missing()
  if(s.stayId&&!await tx.stay.count({where:{id:s.stayId,ownerId}}))missing()
  if(s.bookingId&&!await tx.booking.count({where:{id:s.bookingId,ownerId}}))missing()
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
      if(current.revision!==body.expectedRevision)fail(409,'CONTEXT_STALE')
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

  // SL01 denial seams only. No stay write or booking representation before its slice.
  @Post('stays') @UseGuards(Guard)
  stay(@Req() {user}:Session){
    if(user.kind!=='REGISTERED')fail(403,'REGISTERED_REQUIRED')
    fail(503,'SERVICE_UNAVAILABLE')
  }
  @Get('bookings/:id') @UseGuards(Guard)
  async booking(@Req() {user}:Session,@Param('id') id:string){
    if(user.kind!=='REGISTERED')fail(403,'REGISTERED_REQUIRED')
    if(!uuid.test(id))invalid()
    if(!await this.db.booking.count({where:{id,ownerId:user.id}}))missing()
    fail(503,'SERVICE_UNAVAILABLE')
  }
}
