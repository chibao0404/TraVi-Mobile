import {Controller,Get,ServiceUnavailableException} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'

@Controller('health')
export class HealthController{
  constructor(private readonly database:PrismaClient){}
  @Get('live')
  live(){return {status:'ok'}}
  /** Ready means the database answers and holds the migrated tables. */
  @Get('ready')
  async ready(){
    const migrated=await this.database.$queryRaw<{migrated:boolean}[]>`
      SELECT to_regclass('public.inventory_day') IS NOT NULL AS migrated`.then(([row])=>row?.migrated,()=>false)
    if(!migrated)throw new ServiceUnavailableException()
    return {status:'ok'}
  }
}
