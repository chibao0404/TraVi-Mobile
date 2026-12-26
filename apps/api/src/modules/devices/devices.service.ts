import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {fail,missing} from '../../core/http.js'

@Injectable()
export class DevicesService{
  constructor(private readonly db:PrismaClient){}
  async detach(installationId:string,bindingVersion:number,proof:{token:string}|{ownerId:string}){
    const where={installationId,...('token' in proof?{detachTokenHash:createHash('sha256').update(proof.token).digest('hex')}:proof)}
    const result=await this.db.deviceBinding.updateMany({where:{...where,bindingVersion},data:{active:false}})
    if(result.count)return
    if(!await this.db.deviceBinding.count({where}))missing()
    fail(409,'VERSION_STALE')
  }
}
