import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {BookingsController} from './bookings.controller.js'
import {BookingsService} from './bookings.service.js'

@Module({imports:[IdentityModule],controllers:[BookingsController],providers:[BookingsService]})
export class BookingsModule{}
