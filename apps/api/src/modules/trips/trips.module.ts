import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {SavedTripsController,TripCalendarController} from './saved-trips.controller.js'
import {SavedTripsService} from './saved-trips.service.js'
import {TripsController} from './trips.controller.js'
import {TripsService} from './trips.service.js'

@Module({imports:[IdentityModule],controllers:[TripsController,TripCalendarController,SavedTripsController],providers:[TripsService,SavedTripsService]})
export class TripsModule{}
