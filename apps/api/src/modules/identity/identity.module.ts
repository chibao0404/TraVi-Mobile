import {Module} from '@nestjs/common'
import {IdentityController} from './identity.controller.js'
import {Identity} from './identity.service.js'

/** Import this module to protect a controller with Guard. */
@Module({controllers:[IdentityController],providers:[Identity],exports:[Identity]})
export class IdentityModule{}
