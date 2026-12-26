import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import sharp from 'sharp'
import {fail} from '../../core/http.js'
import {valid} from '../assistant/model/json-schema.js'

const local=createRequire(import.meta.url)
const gateSchema=local('../../../../../packages/contracts/spec/ai/vision_gate.schema.json')
const extractSchema=local('../../../../../packages/contracts/spec/ai/vision_extract.schema.json')
export type File={buffer:Buffer,mimetype:string}
export const invalid=():never=>fail(400,'INVALID_INPUT')
export const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex')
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
