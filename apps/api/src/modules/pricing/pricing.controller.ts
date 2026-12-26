import {Controller,Get,Param,Query,Req,UseGuards} from '@nestjs/common'
import {envelope,invalid} from '../../core/http.js'
import {resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {PricingService} from './pricing.service.js'

@Controller('api/v1/rooms')
@UseGuards(Guard)
export class PricingController{
  constructor(private readonly pricing:PricingService){}
  @Get(':id/calendar')
  async calendar(@Req() {user}:SignedIn,@Param('id') raw:string,@Query() q:Record<string,unknown>){
    const id=resourceId(raw)
    if(Object.keys(q).join()!=='month'||typeof q.month!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(q.month))return invalid()
    return envelope(await this.pricing.calendar(id,q.month,user.id))
  }
}
