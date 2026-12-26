import {Controller,Get,Query} from '@nestjs/common'
import {envelope} from '../../core/http.js'
import {WeatherService} from './weather.service.js'

@Controller('api/v1/weather')
export class WeatherController{
  constructor(private service:WeatherService){}
  @Get()
  async read(@Query() q:Record<string,unknown>){return envelope(await this.service.get(q))}
}
