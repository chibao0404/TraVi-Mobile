import 'reflect-metadata'
import {Module} from '@nestjs/common'
import {NestFactory} from '@nestjs/core'
import type {PrismaClient} from '@prisma/client'
import {DatabaseModule} from './core/database.module.js'
import {AssistantModule} from './modules/assistant/assistant.module.js'
import {BookingsModule} from './modules/bookings/bookings.module.js'
import {CatalogModule} from './modules/catalog/catalog.module.js'
import {ContextsModule} from './modules/contexts/contexts.module.js'
import {DevicesModule} from './modules/devices/devices.module.js'
import {FlashSalesModule} from './modules/flash-sales/flash-sales.module.js'
import {HealthModule} from './modules/health/health.module.js'
import {HomeModule} from './modules/home/home.module.js'
import {IdentityModule} from './modules/identity/identity.module.js'
import {ImagesModule} from './modules/images/images.module.js'
import {MediaModule} from './modules/media/media.module.js'
import {NoticesModule} from './modules/notices/notices.module.js'
import {PartnerModule} from './modules/partner/partner.module.js'
import {PriceWatchModule} from './modules/price-watch/price-watch.module.js'
import {PricingModule} from './modules/pricing/pricing.module.js'
import {ProfileModule} from './modules/profile/profile.module.js'
import {StaysModule} from './modules/stays/stays.module.js'
import {TripsModule} from './modules/trips/trips.module.js'
import {WeatherModule} from './modules/weather/weather.module.js'
import {WeatherService} from './modules/weather/weather.service.js'

@Module({imports:[HealthModule,IdentityModule,ContextsModule,DevicesModule,CatalogModule,PricingModule,FlashSalesModule,NoticesModule,PartnerModule,PriceWatchModule,ProfileModule,
  HomeModule,ImagesModule,StaysModule,BookingsModule,TripsModule,AssistantModule,MediaModule]})
class AppModule{}

/** The caller owns the database client and picks the forecast source. Without one, weather uses fixture data. */
export function createApp(database:PrismaClient,weather=new WeatherService(database)){
  return NestFactory.create({module:AppModule,imports:[DatabaseModule.register(database),WeatherModule.register(weather)]},{logger:false})
}
