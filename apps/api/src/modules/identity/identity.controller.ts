import {Controller,Get,Req,UseGuards} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import {Guard} from './auth.guard.js'
import type {Session} from './identity.service.js'

@Controller('api/v1')
export class IdentityController{
  @Get('me') @UseGuards(Guard)
  me(@Req() req:Session){return envelope(req.user)}
}
