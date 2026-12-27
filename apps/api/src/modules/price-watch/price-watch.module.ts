import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {PriceWatchController} from './price-watch.controller.js'
import {PriceWatchService} from './price-watch.service.js'

@Module({imports:[IdentityModule],controllers:[PriceWatchController],providers:[PriceWatchService]})
export class PriceWatchModule{}
