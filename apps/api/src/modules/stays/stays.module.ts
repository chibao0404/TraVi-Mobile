import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {StaysController} from './stays.controller.js'
import {StaysService} from './stays.service.js'

@Module({imports:[IdentityModule],controllers:[StaysController],providers:[StaysService]})
export class StaysModule{}
