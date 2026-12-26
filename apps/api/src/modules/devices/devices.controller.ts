import {Body,Controller,Delete,Headers,Param} from '@nestjs/common'
import {matches,schemas,uuid} from '../../core/contract.js'
import {envelope,invalid} from '../../core/http.js'
import {Identity} from '../identity/identity.service.js'
import {DevicesService} from './devices.service.js'

@Controller('api/v1/devices')
export class DevicesController{
  constructor(private readonly devices:DevicesService,private readonly identity:Identity){}
  /** Either the signed-in owner or the one-time detach token, never both. */
  @Delete(':id')
  async detach(@Param('id') installationId:string,@Headers('authorization') bearer:string|undefined,
    @Headers('x-device-detach-token') token:string|undefined,@Body() body:any){
    if(!uuid.test(installationId)||!matches(schemas.DetachRequest,body)||bearer&&token)invalid()
    await this.devices.detach(installationId,body.bindingVersion,token?{token}:{ownerId:(await this.identity.verify(bearer)).id})
    return envelope({ok:true})
  }
}
