import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {PartnerController} from './partner.controller.js'
import {PartnerService} from './partner.service.js'

@Module({imports:[IdentityModule],controllers:[PartnerController],providers:[PartnerService]})
export class PartnerModule{}
