import {profile} from './weather-admission.js'
import {WeatherService} from './weather.js'
import {relay} from './booking-relay.js'
import { createApp, openDatabase } from "./app.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const port = Number(process.env.PORT ?? "3000");
if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error("PORT is invalid");

const adapter = profile(process.env);
const database = openDatabase(databaseUrl);
const app = await createApp(database,new WeatherService(database,adapter));
app.enableShutdownHooks();
try {
  if(process.env.SL04_FIXTURE==='1')await relay(app,database,databaseUrl)
  await app.listen(port, process.env.BIND_HOST ?? "127.0.0.1");
} catch (error) {
  await database.$disconnect();
  throw error;
}
