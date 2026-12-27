import {Body,Controller,Delete,Get,HttpCode,Param,Post,Req,UseGuards} from '@nestjs/common'
import {schemas} from '../../core/contract.js'
import {envelope} from '../../core/http.js'
import {body,registered,resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {PriceWatchService,type WatchInput} from './price-watch.service.js'

@Controller('api/v1/price-watches')
@UseGuards(Guard)
export class PriceWatchController{
  constructor(private readonly watches:PriceWatchService){}
  @Get()
  async list(@Req() req:SignedIn){return envelope(await this.watches.list(registered(req)))}
  @Post() @HttpCode(200)
  async add(@Req() req:SignedIn,@Body() input:WatchInput){
    const ownerId=registered(req)
    body(schemas.PriceWatchInput,input)
    return envelope(await this.watches.add(ownerId,{...input,roomId:input.roomId.toLowerCase()}))
  }
  @Delete(':id')
  async stop(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.watches.stop(registered(req),resourceId(id)))}
}
