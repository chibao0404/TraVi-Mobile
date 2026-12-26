import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {NoticesController} from './notices.controller.js'
import {NoticesService} from './notices.service.js'

@Module({imports:[IdentityModule],controllers:[NoticesController],providers:[NoticesService]})
export class NoticesModule{}
