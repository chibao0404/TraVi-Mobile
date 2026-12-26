import {type CanActivate,type ExecutionContext,Injectable} from '@nestjs/common'
import {Identity} from './identity.service.js'

@Injectable()
export class Guard implements CanActivate {
  constructor(private readonly identity:Identity){}
  async canActivate(context:ExecutionContext){
    const req=context.switchToHttp().getRequest()
    const {expiresAt,...user}=await this.identity.verify(req.headers.authorization)
    req.authExpiry=expiresAt
    req.user=user
    return true
  }
}
