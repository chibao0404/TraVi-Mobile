import {MediaGate} from './media-gate.js'
import {FixtureModel} from './fixture-model.js'
import {Assistant} from './assistant.js'
import {WeatherController,WeatherService} from './weather.js'
import {Reservations} from './reservations.js'
import {Stays} from './stays.js'
import {CatalogController} from './catalog.js'
import "reflect-metadata";
import { IdentityController, identityProviders } from "./identity.js";
import { Controller, Get, Module, ServiceUnavailableException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

export function openDatabase(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

@Controller("health")
class HealthController {
  constructor(private readonly database: PrismaClient) {}

  @Get("live")
  live() {
    return { status: "ok" };
  }

  @Get("ready")
  async ready() {
    let migrated: boolean;
    try {
      const [row] = await this.database.$queryRaw<{ migrated: boolean }[]>`
        SELECT to_regclass('public.inventory_day') IS NOT NULL AS migrated
      `;
      migrated = row?.migrated ?? false;
    } catch {
      throw new ServiceUnavailableException();
    }
    if (!migrated) throw new ServiceUnavailableException();
    return { status: "ok" };
  }
}

@Module({})
class AppModule {}

export async function createApp(database: PrismaClient,weather=new WeatherService(database)) {
  return NestFactory.create({
    module: AppModule,
    controllers: [MediaGate,Assistant,WeatherController, Reservations, Stays, CatalogController, HealthController, IdentityController],
    providers: [FixtureModel,{provide:WeatherService,useValue:weather}, ...identityProviders, { provide: PrismaClient, useValue: database }],
  }, { logger: false });
}
