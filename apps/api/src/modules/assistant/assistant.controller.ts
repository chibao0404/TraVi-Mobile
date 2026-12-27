import {Body,Controller,Delete,Get,HttpCode,Param,Post,Query,Req,UseGuards} from '@nestjs/common'
import {envelope,invalid} from '../../core/http.js'
import {resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import type {Session,TurnRequest} from './turn.store.js'
import {TurnsService} from './turns.service.js'

const required='analysisId,contextId,contextRevision,inputSource,resultSetId,text,turnId'
function check(b:any):asserts b is TurnRequest{
  if(!b||Object.keys(b).filter(k=>k!=='parentTurnId').sort().join(',')!==required||
    b.inputSource!=='TEXT'||b.analysisId!==null||typeof b.text!=='string'||!b.text.trim()||b.text.length>2000||
    !Number.isSafeInteger(b.contextRevision)||b.contextRevision<1)invalid()
  resourceId(b.turnId);resourceId(b.contextId)
  if(Object.hasOwn(b,'parentTurnId'))resourceId(b.parentTurnId)
  if(b.resultSetId!==null)resourceId(b.resultSetId)
}
@Controller('api/v1')
@UseGuards(Guard)
export class AssistantController{
  constructor(private readonly turns:TurnsService){}
  @Post('assistant/turns') @HttpCode(202)
  async create(@Req() req:Session,@Body() b:unknown){
    check(b)
    return envelope(await this.turns.create(req,b))
  }
  @Get('assistant/turns/:id')
  async get(@Req() {user}:SignedIn,@Param('id') id:string){return envelope(await this.turns.get(user.id,resourceId(id)))}
  @Delete('assistant/turns/:id')
  async cancel(@Req() {user}:SignedIn,@Param('id') id:string){
    await this.turns.cancel(user.id,resourceId(id))
    return envelope({ok:true})
  }
  @Post('assistant/turns/:id/sponsored-click') @HttpCode(200)
  async click(@Req() {user}:SignedIn,@Param('id') id:string,@Body() b:{campaignId?:string}){
    await this.turns.click(user.id,resourceId(id),resourceId(b?.campaignId??''))
    return envelope({ok:true})
  }
  @Get('contexts/:id/turns')
  async history(@Req() {user}:SignedIn,@Param('id') raw:string,@Query() q:{limit?:string,cursor?:string}){
    const contextId=resourceId(raw),limit=Number(q.limit??20)
    if(!Number.isInteger(limit)||limit<1||limit>50)invalid()
    return envelope(await this.turns.history(user.id,contextId,limit,q.cursor?resourceId(q.cursor):undefined))
  }
  @Delete('contexts/:id/history')
  async erase(@Req() {user}:SignedIn,@Param('id') id:string){
    await this.turns.erase(user.id,resourceId(id))
    return envelope({ok:true})
  }
}
