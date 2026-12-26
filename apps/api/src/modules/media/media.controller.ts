import {Body,Controller,Delete,Get,HttpCode,Param,Post,Req,UploadedFile,UseGuards,UseInterceptors} from '@nestjs/common'
import {FileInterceptor} from '@nestjs/platform-express'
import {envelope} from '../../core/http.js'
import {resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import type {File} from './media.inspection.js'
import {MediaService} from './media.service.js'

const upload=(fileSize:number)=>FileInterceptor('file',{limits:{fileSize,files:1,fields:1,fieldSize:4096}})
@Controller('api/v1/media')
@UseGuards(Guard)
export class MediaController{
  constructor(private readonly media:MediaService){}
  @Post('analyze') @HttpCode(202) @UseInterceptors(upload(5242880))
  async analyze(@Req() {user}:SignedIn,@Body() body:any,@UploadedFile() file?:File){
    return envelope(await this.media.accept(user.id,body,file,false))
  }
  @Post('transcriptions') @HttpCode(202) @UseInterceptors(upload(10485760))
  async transcribe(@Req() {user}:SignedIn,@Body() body:any,@UploadedFile() file?:File){
    return envelope(await this.media.accept(user.id,body,file,true))
  }
  @Get('analyses/:id')
  async analysis(@Req() {user}:SignedIn,@Param('id') id:string){return envelope(await this.media.analysis(user.id,resourceId(id)))}
  @Get('transcriptions/:id')
  async transcription(@Req() {user}:SignedIn,@Param('id') id:string){return envelope(await this.media.transcription(user.id,resourceId(id)))}
  @Delete('analyses/:id')
  async cancelAnalysis(@Req() {user}:SignedIn,@Param('id') id:string){
    await this.media.cancel(user.id,resourceId(id),false)
    return envelope({ok:true})
  }
  @Delete('transcriptions/:id')
  async cancelTranscription(@Req() {user}:SignedIn,@Param('id') id:string){
    await this.media.cancel(user.id,resourceId(id),true)
    return envelope({ok:true})
  }
}
