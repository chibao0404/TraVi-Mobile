import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {TripsController} from './trips.controller.js'
import {TripsService} from './trips.service.js'

@Module({imports:[IdentityModule],controllers:[TripsController],providers:[TripsService]})
export class TripsModule{}
