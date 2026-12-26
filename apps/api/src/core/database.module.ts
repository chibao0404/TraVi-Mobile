import {type DynamicModule,Global,Module} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'

/** One database client for every module. The caller opens and closes it. */
@Global()
@Module({})
export class DatabaseModule{
  static register(database:PrismaClient):DynamicModule{
    return {module:DatabaseModule,providers:[{provide:PrismaClient,useValue:database}],exports:[PrismaClient]}
  }
}
