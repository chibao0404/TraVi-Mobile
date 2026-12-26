import { test } from "node:test";
import request from "supertest";
import {createApp} from '../../dist/app.module.js'
import {openDatabase} from '../../dist/core/database.js'

const connectionString = process.env.DATABASE_URL;
const url = new URL(connectionString);
if (url.hostname !== "127.0.0.1" || !/^\/ie307_sl00_[a-z0-9_]+$/.test(url.pathname)) {
  throw new Error("SL00 requires a loopback fixture database");
}

test("NestJS liveness and PostgreSQL readiness", async t => {
  const database = openDatabase(connectionString);
  const app = await createApp(database);
  t.after(async () => { await app.close(); await database.$disconnect(); });
  await app.init();
  await request(app.getHttpServer()).get("/health/live").expect(200, { status: "ok" });
  await request(app.getHttpServer()).get("/health/ready").expect(200, { status: "ok" });
});

test("NestJS readiness returns 503 when PostgreSQL is unavailable", async t => {
  const database = openDatabase("postgresql://fixture:fixture@127.0.0.1:1/ie307_sl00_unavailable?connect_timeout=1");
  const app = await createApp(database);
  t.after(async () => { await app.close(); await database.$disconnect(); });
  await app.init();
  await request(app.getHttpServer()).get("/health/live").expect(200, { status: "ok" });
  await request(app.getHttpServer()).get("/health/ready").expect(503);
});
