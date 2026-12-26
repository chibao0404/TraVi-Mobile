import {Module} from '@nestjs/common'
import {CatalogModule} from '../catalog/catalog.module.js'
import {IdentityModule} from '../identity/identity.module.js'
import {AssistantController} from './assistant.controller.js'
import {FixtureModel} from './model/model-gateway.js'
import {TurnsService} from './turns.service.js'
import {TurnWorkflow} from './workflow/turn-workflow.js'

@Module({imports:[IdentityModule,CatalogModule],controllers:[AssistantController],providers:[TurnsService,TurnWorkflow,FixtureModel]})
export class AssistantModule{}
