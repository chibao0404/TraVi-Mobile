import {createApp} from './app.module.js'
import {openDatabase} from './core/database.js'
import {liveModel} from './modules/assistant/model/live-model.js'
import {FixtureModel} from './modules/assistant/model/model-gateway.js'
import {relay} from './modules/bookings/booking-relay.js'
import {profile} from './modules/weather/weather-admission.js'
import {WeatherService} from './modules/weather/weather.service.js'

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const port = Number(process.env.PORT ?? "3000");
if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error("PORT is invalid");

const adapter = profile(process.env);
const live = liveModel(process.env);
const database = openDatabase(databaseUrl);
const weather = new WeatherService(database,adapter);
const app = await createApp(database,weather);
// Only the approved demo profile may call the provider on a schedule.
if(adapter.source==='OPEN_METEO'&&process.env.WEATHER_PROFILE==='demo')weather.keepFresh()
if(live)Object.assign(app.get(FixtureModel),live);
app.enableShutdownHooks();
try {
  if(process.env.SL04_FIXTURE==='1')await relay(app,database,databaseUrl)
  await app.listen(port, process.env.BIND_HOST ?? "127.0.0.1");
} catch (error) {
  await database.$disconnect();
  throw error;
}
