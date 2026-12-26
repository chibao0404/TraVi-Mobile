import {Body,Controller,Get,Param,Patch,Post,Req,UseGuards} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {ContextsService} from './contexts.service.js'

@Controller('api/v1/contexts')
@UseGuards(Guard)
export class ContextsController{
  constructor(private readonly contexts:ContextsService){}
  @Post()
  async create(@Req() {user}:SignedIn,@Body() body:unknown){
    const row=await this.contexts.create(user.id,body)
    return envelope(row,row.revision)
  }
  @Get(':id')
  async get(@Req() {user}:SignedIn,@Param('id') id:string){
    const row=await this.contexts.get(user.id,id)
    return envelope(row,row.revision)
  }
  @Patch(':id')
  async update(@Req() {user}:SignedIn,@Param('id') id:string,@Body() body:unknown){
    const row=await this.contexts.update(user.id,id,body)
    return envelope(row,row.revision)
  }
}
