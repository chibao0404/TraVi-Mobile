import {Body,Controller,HttpCode,Post,Req,UseGuards} from '@nestjs/common'
import {matches,schemas} from '../../core/contract.js'
import {envelope,fail,invalid} from '../../core/http.js'
import type {SignedIn} from '../../core/request.js'
import {Guard} from '../identity/auth.guard.js'
import type {TripRequest} from './scheduler.js'
import {TripsService} from './trips.service.js'

const maxNights=7
const DAY=86400000

function check(b:unknown):asserts b is TripRequest{
  if(!b||typeof b!=='object'||Array.isArray(b))invalid()
  const q=b as TripRequest
  for(const [field,rule] of Object.entries(schemas.TripRequest.properties))if(!Object.hasOwn(q,field)||!matches(rule,q[field as keyof TripRequest]))fail(400,'INVALID_INPUT',field)
  if(Object.keys(q).length!==schemas.TripRequest.required.length)invalid()
  if(new Set(q.interests).size!==q.interests.length)fail(400,'INVALID_INPUT','interests')
  const nights=(Date.parse(q.checkOut)-Date.parse(q.checkIn))/DAY
  if(nights<1||nights>maxNights)fail(400,'INVALID_INPUT','checkOut')
}
@Controller('api/v1/trips')
@UseGuards(Guard)
export class TripsController{
  constructor(private readonly trips:TripsService){}
  @Post('preview') @HttpCode(200)
  async preview(@Req() {user}:SignedIn,@Body() q:unknown){
    check(q)
    return envelope(await this.trips.preview(user.id,q))
  }
}
