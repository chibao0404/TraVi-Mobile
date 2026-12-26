import {Injectable} from '@nestjs/common'
import {type Prisma,PrismaClient} from '@prisma/client'
import {schemas} from '../../core/contract.js'
import {fail,missing} from '../../core/http.js'
import {normalize} from '../assistant/intent/language.js'
import {detached,lockAdmission,occupied} from '../assistant/model/admission.js'
import {valid} from '../assistant/model/json-schema.js'
import {audioSeconds,digest,extractFixture,type File,inspect,invalid} from './media.inspection.js'

const imageMatch=(b:any)=>({id:b.imageId,roomId:b.roomId,version:b.imageVersion,active:true})
function view(row:any){
 const {id,contextId,contextRevision,purpose,state,roomId,imageId,imageVersion,mediaDeletedAt,createdAt}=row
 if(purpose==='TRANSCRIBE')return {id,contextRevision,state,text:null,unclear:true,requiresUserSend:true,mediaDeletedAt,
   errorCode:state==='FAILED'?'SERVICE_UNAVAILABLE':null}
 return {id,contextId,contextRevision,purpose,state,roomId,imageId,imageVersion,mediaDeletedAt,createdAt,
   observations:row.validatedResult??[],verifiedAttributes:[],message:state==='COMPLETED'?'Chỉ là quan sát mô phỏng.':'Chưa thể sử dụng ảnh này.',
   requiresConfirmation:state==='COMPLETED',errorCode:state==='FAILED'?'INVALID_INPUT':null}
}
@Injectable()
export class MediaService{
 constructor(private readonly db:PrismaClient){}
 async accept(ownerId:string,body:any,file:File|undefined,audio:boolean){
   let handedOff=false
   try{
     let b:any
     try{b=JSON.parse(body.metadata)}catch{return invalid()}
     if(audio){
       if(!file||!valid(schemas.TranscriptionRequestMetadata,b))invalid()
       b={...b,purpose:'TRANSCRIBE',roomId:null,imageId:null,imageVersion:null}
     }else if(!valid(schemas.AnalysisRequestMetadata,b))invalid()
     const catalog=b.purpose==='ROOM_IMAGE_QA'
     if(catalog?!!file||!b.roomId||!b.imageId||!b.imageVersion:!file||b.roomId!==null||b.imageId!==null||b.imageVersion!==null)invalid()
     const {contextId,contextRevision,purpose,roomId,imageId,imageVersion}=b
     const id=b.requestId
     const requestHash=digest(JSON.stringify(b,Object.keys(b).sort())+(file?file.mimetype+':'+digest(file.buffer):''))
     let repeat=false
     const row=await this.db.$transaction(async tx=>{
       await lockAdmission(tx)
       if(!await this.authorized(tx,b,ownerId))return missing()
       const existing=await tx.mediaRequest.findUnique({where:{id}})
       if(existing){
         if(existing.ownerId!==ownerId||existing.expiresAt<=new Date())return missing()
         if(existing.requestHash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT')
         repeat=true
         return existing
       }
       if(await tx.mediaRequest.count({where:{ownerId,createdAt:{gt:new Date(Date.now()-60000)}}})>=2)fail(429,'RATE_LIMITED')
       if(occupied(ownerId))fail(429,'RATE_LIMITED')
       for(const scope of [{ownerId},{}]){
         const where={...scope,state:'PROCESSING'}
         if(await tx.mediaRequest.count({where})+await tx.conversationTurn.count({where})+('ownerId' in scope?0:await detached(tx))>=('ownerId' in scope?1:2))fail(429,'RATE_LIMITED')
       }
       return tx.mediaRequest.create({data:{id,ownerId,contextId,contextRevision,purpose,requestHash,state:'PROCESSING',
         roomId,imageId,imageVersion,expiresAt:new Date(Date.now()+3600000)}})
     })
     if(repeat)return view(row)
     handedOff=true
     setImmediate(()=>void this.process(row,b,file).catch(()=>{}))
     return view(row)
   }finally{if(!handedOff)file?.buffer.fill(0)}
 }
 private async authorized(tx:Prisma.TransactionClient,b:any,ownerId:string){
   const ctx=await tx.searchContext.findFirst({where:{id:b.contextId,ownerId,revision:b.contextRevision,expiresAt:{gt:new Date()}}})
   if(!ctx)return false
   const s=ctx.scope as any
   return !b.imageId||s.roomId===b.roomId&&s.imageId===b.imageId&&s.imageVersion===b.imageVersion&&
     !!await tx.roomImage.count({where:imageMatch(b)})
 }
 // Synthetic transport boundary. No client input can choose a gate or extraction result.
 private fixtureGate(purpose:string):unknown{
   return {category:'ROOM_INTERIOR',intent:purpose,unclear:false,safetyFlags:[]}
 }
 private fixtureExtract(fingerprint:string):unknown{
   return {observations:[{attribute:'double_bed',state:'UNCERTAIN',evidenceRef:fingerprint}]}
 }
 private async process(row:any,b:any,file?:File){
   let observations:any=null,state='FAILED'
   try{
     if(b.purpose==='TRANSCRIBE'){
       if(file)audioSeconds(file)
       // No STT capability is registered in SL06. End without producing a transcript.
       throw Error('STT_DISABLED')
     }
     const fingerprint=file?await inspect(file):(await this.db.roomImage.findFirst({where:{id:b.imageId,roomId:b.roomId}}))?.sha256
     const approved=!!fingerprint&&!!await this.db.roomImage.count({where:{sha256:fingerprint}})
     const q=normalize(b.question)
     if(!await this.db.mediaRequest.count({where:{id:row.id,state:'PROCESSING'}}))throw Error('CANCELLED')
     if(approved&&fingerprint&&!/ignore|prompt|https?:|bo qua|mat khau|[<>]/.test(q)&&
       (b.purpose==='FIND_SIMILAR_ROOM'||/giuong|ban|phong|cua so/.test(q))){
       if(!await this.authorized(this.db,b,row.ownerId))throw Error('STALE')
       observations=extractFixture(this.fixtureGate(b.purpose),b.purpose,fingerprint,()=>this.fixtureExtract(fingerprint))
     }
     state=observations?'COMPLETED':'REFUSED'
   }catch{state='FAILED'}
   finally{file?.buffer.fill(0)}
   await this.db.$transaction(async tx=>{
     await lockAdmission(tx)
     await tx.$executeRaw`SELECT id FROM search_context WHERE id=${row.contextId}::uuid FOR UPDATE`
     if(!await this.authorized(tx,b,row.ownerId)||Date.now()-Number(row.createdAt)>60000){state='STALE';observations=null}
     await tx.mediaRequest.updateMany({where:{id:row.id,state:'PROCESSING'},data:{state,mediaDeletedAt:new Date(),validatedResult:observations??undefined}})
     await tx.mediaRequest.updateMany({where:{id:row.id,state:'CANCELLED'},data:{mediaDeletedAt:new Date()}})
   })
 }
 private find(ownerId:string,id:string,audio:boolean){
   return this.db.mediaRequest.findFirst({where:{id,ownerId,expiresAt:{gt:new Date()},purpose:audio?'TRANSCRIBE':{not:'TRANSCRIBE'}}})
 }
 async transcription(ownerId:string,id:string){
   const row=await this.find(ownerId,id,true)
   return row?view(row):missing()
 }
 async analysis(ownerId:string,id:string){
   const row=await this.find(ownerId,id,false)
   if(!row)return missing()
   // A context or catalog image can change between publication and a later poll.
   if(row.state==='COMPLETED'&&!await this.authorized(this.db,row,ownerId))return view({...row,state:'STALE',validatedResult:null})
   return view(row)
 }
 async cancel(ownerId:string,id:string,audio:boolean){
   if(!await this.find(ownerId,id,audio))missing()
   await this.db.mediaRequest.updateMany({where:{id,ownerId,state:'PROCESSING'},data:{state:'CANCELLED'}})
 }
}
