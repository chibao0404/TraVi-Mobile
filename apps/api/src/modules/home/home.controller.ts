import {Controller,Get,Query,Req,UseGuards} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {HomeService} from './home.service.js'

@Controller('api/v1/home')
@UseGuards(Guard)
export class HomeController{
  constructor(private readonly home:HomeService){}
  @Get()
  async feed(@Req() {user}:SignedIn){return envelope(await this.home.feed(user.id))}
  @Get('suggestions')
  async more(@Req() {user}:SignedIn,@Query('cursor') cursor:unknown){return envelope(await this.home.more(user.id,cursor))}
}
