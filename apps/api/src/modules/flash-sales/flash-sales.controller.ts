import {Controller,Get,Req,UseGuards} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {FlashSalesService} from './flash-sales.service.js'

@Controller('api/v1/flash-sales')
@UseGuards(Guard)
export class FlashSalesController{
  constructor(private readonly sales:FlashSalesService){}
  @Get()
  async list(@Req() {user}:SignedIn){return envelope(await this.sales.feed(user.id))}
}
