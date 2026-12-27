import {Body,Controller,Get,Put,Req,UseGuards} from '@nestjs/common'
import {schemas} from '../../core/contract.js'
import {envelope} from '../../core/http.js'
import {body,registered,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {type ProfileInput,ProfileService} from './profile.service.js'

@Controller('api/v1/profile')
@UseGuards(Guard)
export class ProfileController{
  constructor(private readonly profile:ProfileService){}
  @Get()
  async read(@Req() req:SignedIn){return envelope(await this.profile.read(registered(req)))}
  @Put()
  async save(@Req() req:SignedIn,@Body() input:ProfileInput){
    const ownerId=registered(req)
    body(schemas.ProfileInput,input)
    return envelope(await this.profile.save(ownerId,input))
  }
}
