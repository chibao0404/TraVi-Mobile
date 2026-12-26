import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {fail,missing} from '../../core/http.js'
import {readOnly} from '../../core/transaction.js'
import {rank} from '../catalog/ranking.js'
import {WeatherService} from '../weather/weather.service.js'
import type {TripRequest} from './scheduler.js'
import {planTrip} from './trip-planner.js'

@Injectable()
export class TripsService{
  constructor(private readonly db:PrismaClient,private readonly weather:WeatherService){}
  /** Suggests only. Nothing is saved, held or booked here. */
  async preview(ownerId:string,q:TripRequest){
    const {locationId,checkIn,checkOut,guests}=q
    const place=await readOnly(this.db,tx=>tx.location.findUnique({where:{id:locationId}}))
    if(!place)return missing()
    if(checkIn<new Intl.DateTimeFormat('sv-SE',{timeZone:place.timezone}).format(Date.now()))fail(400,'INVALID_INPUT','checkIn')
    // Outside the transaction: a slow weather provider must not hold a database connection.
    const forecast=await this.weather.get({locationId,checkIn,checkOut})
    return readOnly(this.db,async tx=>{
      // The same ranking as search, so the room price here equals the search price.
      const cards=await rank(tx,{locationId,checkIn,checkOut,guests,budgetTotalVnd:null,mandatory:[],preferences:[],sort:'PRICE_ASC'},ownerId)
      return planTrip(tx,q,place.label,forecast,cards)
    })
  }
}
