import {Body,Controller,Get,HttpCode,Post,Req,UseGuards} from '@nestjs/common'
import {matches,schemas} from '../../core/contract.js'
import {envelope,invalid} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {NoticesService} from './notices.service.js'

@Controller('api/v1/notices')
@UseGuards(Guard)
export class NoticesController{
  constructor(private readonly notices:NoticesService){}
  @Get()
  async list(@Req() {user}:SignedIn){return envelope(await this.notices.feed(user.id))}
  @Post('seen') @HttpCode(200)
  async seen(@Req() {user}:SignedIn,@Body() body:{until:string}){
    if(!matches(schemas.NoticeSeen,body))invalid()
    return envelope(await this.notices.seen(user.id,new Date(body.until)))
  }
}
