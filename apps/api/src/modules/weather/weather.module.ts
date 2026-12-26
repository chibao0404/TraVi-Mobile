import {type DynamicModule,Global,Module} from '@nestjs/common'
import {WeatherController} from './weather.controller.js'
import {WeatherService} from './weather.service.js'

/** Built outside, because the startup decides which forecast source is allowed. Trips and the assistant read it too. */
@Global()
@Module({})
export class WeatherModule{
  static register(weather:WeatherService):DynamicModule{
    return {module:WeatherModule,controllers:[WeatherController],providers:[{provide:WeatherService,useValue:weather}],exports:[WeatherService]}
  }
}
