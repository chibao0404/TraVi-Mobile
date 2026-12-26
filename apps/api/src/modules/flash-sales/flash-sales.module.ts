import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {FlashSalesController} from './flash-sales.controller.js'
import {FlashSalesService} from './flash-sales.service.js'

@Module({imports:[IdentityModule],controllers:[FlashSalesController],providers:[FlashSalesService]})
export class FlashSalesModule{}
