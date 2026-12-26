import {Module} from '@nestjs/common'
import {IdentityModule} from '../identity/identity.module.js'
import {ContextsController} from './contexts.controller.js'
import {ContextsService} from './contexts.service.js'

@Module({imports:[IdentityModule],controllers:[ContextsController],providers:[ContextsService]})
export class ContextsModule{}
