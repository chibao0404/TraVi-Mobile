import {Body,Controller,Get,Delete,Post,Param,Req,UseGuards,UseInterceptors,UploadedFile,HttpCode} from '@nestjs/common'
import {FileInterceptor} from '@nestjs/platform-express'
import {PrismaClient,type Prisma} from '@prisma/client'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import sharp from 'sharp'
import {Guard,schemas,fail,envelope} from './identity.js'
import {lockAdmission,valid,occupied,detached} from './fixture-model.js'
import {normalize} from './assistant-policy.js'

const local=createRequire(import.meta.url)
const bindings=()=>local('../../../packages/test-fixtures/data/Seed_Data.json').approvedAssetBindings as {imageId:string,roomId:string,sha256:string}[]
const gateSchema=local('../../../packages/contracts/spec/ai/vision_gate.schema.json')
const extractSchema=local('../../../packages/contracts/spec/ai/vision_extract.schema.json')
type File={buffer:Buffer,mimetype:string}
const invalid=():never=>fail(400,'INVALID_INPUT')
const missing=():never=>fail(404,'NOT_FOUND')
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
export async function inspect(file:File){
 const bytes=file.buffer
 if(!bytes.length||bytes.length>5242880)invalid()
 const image=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'})
 const m=await image.metadata()
 if(!['jpeg','png','webp'].includes(m.format)||file.mimetype!=='image/'+m.format||
   (m.pages??1)!==1||Math.min(m.width,m.height)<64||m.width*m.height>20000000)invalid()
 const clean=await image.rotate().resize(1536,1536,{fit:'inside',withoutEnlargement:true}).jpeg().toBuffer()
 try{
   if(clean.length>2097152||(await sharp(clean).stats()).entropy<1)invalid()
   return digest(bytes)
 }finally{clean.fill(0)}
}
export function extractFixture(gate:any,purpose:string,ref:string,extract:()=>unknown){
 if(!valid(gateSchema,gate)||gate.category!=='ROOM_INTERIOR'||gate.intent!==purpose||gate.unclear||gate.safetyFlags.length)return null
 const result:any=extract()
 if(!valid(extractSchema,result)||result.observations.some((o:any)=>o.evidenceRef!==ref)||
   new Set(result.observations.map((o:any)=>o.attribute)).size!==result.observations.length)return null
 return result.observations.map(({attribute,state}:any)=>({attribute,state,note:'Quan sát mô phỏng, chưa xác nhận từ danh mục.'}))
}
type Request={user:{id:string}}
const upload=FileInterceptor('file',{limits:{fileSize:5242880,files:1,fields:1,fieldSize:4096}})
const imageMatch=(b:any)=>({id:b.imageId,roomId:b.roomId,version:b.imageVersion,active:true})
export function audioSeconds({mimetype,buffer:b}:File){
 if(b.length<44||b.length>10485760)invalid()
 const tag=(p:number)=>b.toString('ascii',p,p+4)
 if(['audio/wav','audio/x-wav'].includes(mimetype)){
   if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||tag(12)!=='fmt '||b.readUInt32LE(4)+8!==b.length||
      b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||tag(36)!=='data'||b.readUInt32LE(40)+44!==b.length)invalid()
   const channels=b.readUInt16LE(22),rate=b.readUInt32LE(24),bits=b.readUInt16LE(34)
   if(![1,2].includes(channels)||rate<8000||rate>96000||![8,16,24,32].includes(bits)||
      b.readUInt32LE(28)!==channels*rate*bits/8||b.readUInt16LE(32)!==channels*bits/8)invalid()
   const seconds=(b.length-44)/b.readUInt32LE(28)
   return seconds>0&&seconds<=30?seconds:invalid()
 }
 // Only inspect the bounded container header. Never forward unverified streams to STT.
 if(!['audio/mp4','audio/m4a','audio/x-m4a'].includes(mimetype)||tag(4)!=='ftyp')invalid()
 let seconds=0,media=false
 for(let p=0;p+8<=b.length;){
   const size=b.readUInt32BE(p)
   if(size<8||p+size>b.length)invalid()
   if(tag(p+4)==='mdat'&&size>8)media=true
   if(tag(p+4)==='moov'){
     for(let j=p+8;j+8<=p+size;){
       const len=b.readUInt32BE(j)
       if(len<8||j+len>p+size)invalid()
       if(tag(j+4)==='mvhd'){
         if(len<28||b[j+8]!==0||seconds)invalid()
         seconds=b.readUInt32BE(j+24)/b.readUInt32BE(j+20)
       }
       j+=len
     }
   }
   p+=size
 }
 return media&&seconds>0&&seconds<=30?seconds:invalid()
}
function view(row:any){
 const {id,contextId,contextRevision,purpose,state,roomId,imageId,imageVersion,mediaDeletedAt,createdAt}=row
 if(purpose==='TRANSCRIBE')return {id,contextRevision,state,text:null,unclear:true,requiresUserSend:true,mediaDeletedAt,
   errorCode:state==='FAILED'?'SERVICE_UNAVAILABLE':null}
 return {id,contextId,contextRevision,purpose,state,roomId,imageId,imageVersion,mediaDeletedAt,createdAt,
   observations:row.validatedResult??[],verifiedAttributes:[],message:state==='COMPLETED'?'Chỉ là quan sát mô phỏng.':'Chưa thể sử dụng ảnh này.',
   requiresConfirmation:state==='COMPLETED',errorCode:state==='FAILED'?'INVALID_INPUT':null}
}
@Controller('api/v1/media')
@UseGuards(Guard)
export class MediaGate{
 constructor(private db:PrismaClient){}
 @Post('analyze') @HttpCode(202) @UseInterceptors(upload)
 async analyze(@Req() req:Request,@Body() body:any,@UploadedFile() file?:File){
   return this.accept(req,body,file,false)
 }
 @Post('transcriptions') @HttpCode(202)
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10485760,files:1,fields:1,fieldSize:4096}}))
 async transcribe(@Req() req:Request,@Body() body:any,@UploadedFile() file?:File){
   return this.accept(req,body,file,true)
 }
 private async accept(req:Request,body:any,file:File|undefined,audio:boolean){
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
     const ownerId=req.user.id,id=b.requestId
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
     if(repeat)return envelope(view(row))
     handedOff=true
     setImmediate(()=>void this.process(row,b,file).catch(()=>{}))
     return envelope(view(row))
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
     const fingerprint=file?await inspect(file):bindings().find(a=>a.roomId===b.roomId&&a.imageId===b.imageId)?.sha256
     const approved=bindings().some(a=>a.sha256===fingerprint)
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
 @Get('transcriptions/:id')
 async audio(@Req() req:Request,@Param('id') id:string){
   if(!valid({type:'string',format:'uuid'},id))invalid()
   const row=await this.db.mediaRequest.findFirst({where:{id,ownerId:req.user.id,expiresAt:{gt:new Date()},purpose:'TRANSCRIBE'}})
   return row?envelope(view(row)):missing()
 }
 @Delete('transcriptions/:id')
 async stopAudio(@Req() req:Request,@Param('id') id:string){
   await this.audio(req,id)
   await this.db.mediaRequest.updateMany({where:{id,ownerId:req.user.id,purpose:'TRANSCRIBE',state:'PROCESSING'},data:{state:'CANCELLED'}})
   return envelope({ok:true})
 }
 @Get('analyses/:id')
 async get(@Req() req:Request,@Param('id') id:string){
   if(!valid({type:'string',format:'uuid'},id))invalid()
   const row=await this.db.mediaRequest.findFirst({where:{id,ownerId:req.user.id,expiresAt:{gt:new Date()},purpose:{not:'TRANSCRIBE'}}})
   if(!row)return missing()
   // A context or catalog image can change between publication and a later poll.
   if(row.state==='COMPLETED'&&!await this.authorized(this.db,row,req.user.id))
     return envelope(view({...row,state:'STALE',validatedResult:null}))
   return envelope(view(row))
 }
 @Delete('analyses/:id')
 async cancel(@Req() req:Request,@Param('id') id:string){
   await this.get(req,id)
   await this.db.mediaRequest.updateMany({where:{id,ownerId:req.user.id,state:'PROCESSING'},data:{state:'CANCELLED'}})
   return envelope({ok:true})
 }
}
