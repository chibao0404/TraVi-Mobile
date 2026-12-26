import {Body,Controller,Delete,Get,Headers,Param,Patch,Post,Query,Req,UseGuards} from '@nestjs/common'
import {matches,schemas} from '../../core/contract.js'
import {envelope,fail,invalid} from '../../core/http.js'
import {body,registered,resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import type {Write} from './stay-record.js'
import {StaysService} from './stays.service.js'

function check(body:Write,update:boolean){
  const rule=update?schemas.StayUpdate:schemas.StayWrite
  if(!body||typeof body.label!=='string'||!body.label.trim()||body.label.length>80||
    !matches({...rule,properties:{...rule.properties,label:{type:'string',enum:[body.label]}}},body)||
    !body.candidateRoomIds.length||new Set(body.candidateRoomIds.map(x=>x.toLowerCase())).size!==body.candidateRoomIds.length)
    fail(400,'INVALID_INPUT')
}
@Controller('api/v1/stays')
@UseGuards(Guard)
export class StaysController{
  constructor(private readonly stays:StaysService){}
  @Get()
  async list(@Req() req:SignedIn,@Query() q:{limit?:string,cursor?:string}){
    const ownerId=registered(req),limit=Number(q.limit??20)
    if(!Number.isInteger(limit)||limit<1||limit>50)invalid()
    return envelope(await this.stays.list(ownerId,limit,q.cursor?resourceId(q.cursor):undefined))
  }
  @Get(':id')
  async get(@Req() req:SignedIn,@Param('id') id:string){
    const stay=await this.stays.get(registered(req),resourceId(id))
    return envelope(stay,stay.revision)
  }
  @Post()
  create(@Req() req:SignedIn,@Body() b:Write,@Headers('idempotency-key') key:string){
    const ownerId=registered(req)
    check(b,false)
    return this.stays.create(ownerId,key,b)
  }
  @Patch(':id')
  update(@Req() req:SignedIn,@Param('id') id:string,@Body() b:Write){
    const ownerId=registered(req)
    check(b,true)
    return this.stays.update(ownerId,resourceId(id),b)
  }
  @Delete(':id')
  remove(@Req() req:SignedIn,@Param('id') id:string,@Body() b:{expectedRevision:number},@Headers('idempotency-key') key:string){
    const ownerId=registered(req)
    body(schemas.DeleteStayRequest,b)
    return this.stays.remove(ownerId,key,resourceId(id),b)
  }
}
