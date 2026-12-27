import {Body,Controller,Delete,Get,HttpCode,Param,Post,Put,Req,Res,UseGuards} from '@nestjs/common'
import {schemas} from '../../core/contract.js'
import {envelope} from '../../core/http.js'
import {body,registered,resourceId,type SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import {SavedTripsService,type TripEdit} from './saved-trips.service.js'

/** Opened by a calendar app without a sign-in. The random address is the permission. */
@Controller('api/v1/trips/calendar')
export class TripCalendarController{
  constructor(private readonly trips:SavedTripsService){}
  @Get(':key')
  async read(@Param('key') key:string,@Res() res:{setHeader:(name:string,value:string)=>void,end:(text:string)=>void}){
    const text=await this.trips.calendar(key)
    res.setHeader('Content-Type','text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition','attachment; filename="travi-lich-trinh.ics"')
    res.setHeader('Cache-Control','private, no-store')
    res.end(text)
  }
}
@Controller('api/v1/trips')
@UseGuards(Guard)
export class SavedTripsController{
  constructor(private readonly trips:SavedTripsService){}
  @Get()
  async list(@Req() req:SignedIn){return envelope(await this.trips.list(registered(req)))}
  @Post() @HttpCode(200)
  async save(@Req() req:SignedIn,@Body() input:{turnId:string}){
    const ownerId=registered(req)
    body(schemas.TripSave,input)
    return envelope(await this.trips.save(ownerId,input.turnId))
  }
  @Get(':id')
  async read(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.trips.read(registered(req),resourceId(id)))}
  @Get(':id/places')
  async places(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.trips.places(registered(req),resourceId(id)))}
  @Put(':id')
  async edit(@Req() req:SignedIn,@Param('id') id:string,@Body() input:TripEdit){
    const ownerId=registered(req)
    body(schemas.TripEdit,input)
    return envelope(await this.trips.edit(ownerId,resourceId(id),input))
  }
  @Delete(':id')
  async remove(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.trips.remove(registered(req),resourceId(id)))}
  @Post(':id/calendar') @HttpCode(200)
  async link(@Req() req:SignedIn,@Param('id') id:string){return envelope(await this.trips.link(registered(req),resourceId(id)))}
}
