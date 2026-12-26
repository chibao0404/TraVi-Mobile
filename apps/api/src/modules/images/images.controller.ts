import {Controller,Get,Param,Res} from '@nestjs/common'
import {resourceId} from '../../core/request.js'
import {ImagesService} from './images.service.js'

type Reply={setHeader:(name:string,value:string)=>void,end:(bytes:Buffer)=>void}
/** Catalog photos are public. */
@Controller('api/v1/images')
export class ImagesController{
  constructor(private readonly images:ImagesService){}
  @Get(':id')
  async read(@Param('id') id:string,@Res() res:Reply){
    const {bytes,type}=await this.images.read(resourceId(id))
    res.setHeader('Content-Type',type)
    // The app asks with ?v=version, so an edited photo gets a new address.
    res.setHeader('Cache-Control','public, max-age=86400')
    res.end(bytes)
  }
}
