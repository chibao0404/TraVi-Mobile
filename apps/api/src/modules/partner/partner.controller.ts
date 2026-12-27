import {Body,Controller,Get,Headers,HttpCode,Param,Post,Req,UseGuards} from '@nestjs/common'
import {schemas} from '../../core/contract.js'
import {envelope} from '../../core/http.js'
import {body,resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import type {SaleInput} from './partner-sale.js'
import {PartnerService} from './partner.service.js'

@Controller('api/v1/partner')
@UseGuards(Guard)
export class PartnerController{
  constructor(private readonly partner:PartnerService){}
  @Get('rooms')
  async rooms(@Req() req:SignedIn){return envelope(await this.partner.rooms(await this.partner.hotels(req)))}
  @Get('requests')
  async requests(@Req() req:SignedIn){return envelope(await this.partner.requests(await this.partner.hotels(req)))}
  @Post('requests/:id/answer') @HttpCode(200)
  async answer(@Req() req:SignedIn,@Param('id') id:string,@Body() b:{accepted:boolean,reply:string}){
    const hotels=await this.partner.hotels(req)
    body(schemas.PartnerAnswer,b)
    return envelope(await this.partner.answer(req.user.id,hotels,resourceId(id).toLowerCase(),b))
  }
  @Get('flash-sales')
  async list(@Req() req:SignedIn){return envelope(await this.partner.sales(await this.partner.hotels(req)))}
  @Post('flash-sales')
  async submit(@Req() req:SignedIn,@Body() b:SaleInput,@Headers('idempotency-key') key:string){
    await this.partner.hotels(req)
    body(schemas.PartnerSaleRequest,b)
    return this.partner.submit(req.user.id,key,{...b,roomId:resourceId(b.roomId).toLowerCase()})
  }
  @Post('flash-sales/:id/withdraw') @HttpCode(200)
  async withdraw(@Req() req:SignedIn,@Param('id') id:string,@Headers('idempotency-key') key:string){
    await this.partner.hotels(req)
    return this.partner.withdraw(req.user.id,key,resourceId(id).toLowerCase())
  }
}
