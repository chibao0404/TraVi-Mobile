import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {HomeController} from './home.controller.js'
import {HomeService} from './home.service.js'

@Module({imports:[IdentityModule],controllers:[HomeController],providers:[HomeService]})
export class HomeModule{}
