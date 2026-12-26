import {Body,Controller,Get,HttpCode,Param,Post,Query,Req,UseGuards} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {CatalogService,type ContextSearch} from './catalog.service.js'
import {integer,invalid,pageArgs,parse,type QueryParams,uuid,validate} from './criteria.js'

@Controller('api/v1')
export class CatalogController{
  constructor(private readonly catalog:CatalogService){}
  @Get('locations')
  async locations(@Query() q:QueryParams){
    const {limit,cursor}=pageArgs(q,50)
    return envelope(await this.catalog.locations(limit,cursor))
  }
  @Get('places')
  async places(@Query() q:QueryParams){
    if(Object.keys(q).some(key=>key!=='q')||typeof q.q!=='string'||!q.q.trim()||q.q.length>80)invalid('q')
    return envelope(await this.catalog.places(q.q as string))
  }
  @Get('hotels/:id')
  async hotel(@Param('id') id:string){
    const hotel=await this.catalog.hotel(uuid(id))
    return envelope(hotel,hotel.version)
  }
  @Get('contexts/:id/hotels/:hotelId/rooms') @UseGuards(Guard)
  async hotelRooms(@Req() {user}:SignedIn,@Param('id') id:string,@Param('hotelId') hotelId:string){
    const data=await this.catalog.hotelRooms(user.id,uuid(id),uuid(hotelId))
    return envelope(data,data.contextRevision)
  }
  @Get('rooms/:id')
  async room(@Param('id') id:string){
    const room=await this.catalog.room(uuid(id))
    return envelope(room,room.version)
  }
  @Get('rooms')
  async search(@Query() q:QueryParams){
    const criteria=parse(q),revision=integer(q.contextRevision,'contextRevision')
    const {cursor,limit}=pageArgs(q,20)
    validate(criteria)
    return envelope(await this.catalog.search(criteria,revision,limit,cursor??null),revision)
  }
  @Post('contexts/:id/search') @HttpCode(200) @UseGuards(Guard)
  async context(@Req() {user}:SignedIn,@Param('id') id:string,@Body() b:ContextSearch){
    if(!b||Object.keys(b).length!==(Object.hasOwn(b,'continuationTurnId')?4:3)||!Number.isInteger(b.expectedRevision)||b.expectedRevision<1||b.expectedRevision>2147483647)invalid('expectedRevision')
    if(!Number.isInteger(b.limit)||b.limit<1||b.limit>20)invalid('limit')
    if(b.cursor!==null&&(typeof b.cursor!=='string'||!b.cursor||b.cursor.length>512))invalid('cursor')
    const page=await this.catalog.searchContext(user.id,uuid(id),b)
    return envelope(page,page.contextRevision)
  }
}
