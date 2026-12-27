import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {ProfileController} from './profile.controller.js'
import {ProfileService} from './profile.service.js'

@Module({imports:[IdentityModule],controllers:[ProfileController],providers:[ProfileService]})
export class ProfileModule{}
