import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { PgBoss } from "pg-boss";

const connectionString = process.env.DATABASE_URL;
const dbUrl = new URL(connectionString);
if (dbUrl.hostname !== "127.0.0.1" || !/^\/ie307_sl00_[a-z0-9_]+$/.test(dbUrl.pathname)) {
  throw new Error("SL00 requires a separate loopback ie307_sl00 database");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const holder = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

test("Prisma migration preserves PostgreSQL checks, partial indexes, and exclusive row locks", async t => {
  t.after(async () => { await Promise.all([prisma.$disconnect(), holder.$disconnect()]); });
  const constraints = await prisma.$queryRaw`
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
    AND indexname IN ('booking_one_active_stay_idx', 'booking_pending_idx', 'outbox_pending_idx')
    AND indexdef LIKE '% WHERE %'
  `;
  assert.equal(constraints.length, 3);

  const location = randomUUID(), hotel = randomUUID(), policy = randomUUID(), room = randomUUID();
  const date = "2026-12-20";
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`INSERT INTO location VALUES (${location}::uuid, 'Đà Lạt (fixture)', 'Asia/Ho_Chi_Minh', 11.94, 108.45)`;
    await tx.$executeRaw`INSERT INTO hotel (id, location_id, name, address, check_in_time, check_out_time)
      VALUES (${hotel}::uuid, ${location}::uuid, 'Mẫu SL00', 'Fixture', '14:00', '11:00')`;
    await tx.$executeRaw`INSERT INTO policy VALUES (${policy}::uuid, 1, 'Fixture', true, true, '00:00')`;
    await tx.$executeRaw`INSERT INTO room_type (id, hotel_id, name, capacity, policy_id, policy_version)
      VALUES (${room}::uuid, ${hotel}::uuid, 'Fixture', 2, ${policy}::uuid, 1)`;
    await tx.$executeRaw`INSERT INTO inventory_day (room_id, date, capacity)
      VALUES (${room}::uuid, ${date}::date, 1)`;
  });
  assert.equal(await prisma.$executeRaw`UPDATE inventory_day SET capacity=capacity WHERE room_id=${room}::uuid`, 1);
  await assert.rejects(prisma.$executeRaw`UPDATE inventory_day SET held=2 WHERE room_id=${room}::uuid`, /23514|check constraint/i);

  let release;
  const mayCommit = new Promise(resolve => { release = resolve; });
  let locked;
  const rowLocked = new Promise(resolve => { locked = resolve; });
  const reservation = holder.$transaction(async tx => {
    await tx.$queryRaw`SELECT capacity FROM inventory_day WHERE room_id=${room}::uuid AND date=${date}::date FOR UPDATE`;
    locked();
    await mayCommit;
    return tx.$executeRaw`UPDATE inventory_day SET held=held+1 WHERE room_id=${room}::uuid AND capacity-held-confirmed>=1`;
  }, { timeout: 15000 });

  try {
    await Promise.race([rowLocked, reservation.then(() => { throw new Error("Lock was released unexpectedly"); })]);
    await assert.rejects(prisma.$queryRaw`SELECT capacity FROM inventory_day WHERE room_id=${room}::uuid FOR UPDATE NOWAIT`, /55P03|could not obtain lock/i);
  } finally {
    release();
    assert.equal(await reservation, 1);
  }
  const another = await prisma.$executeRaw`UPDATE inventory_day SET held=held+1 WHERE room_id=${room}::uuid AND capacity-held-confirmed>=1`;
  assert.equal(another, 0);
  const [inventory] = await prisma.$queryRaw`SELECT capacity, held, confirmed FROM inventory_day WHERE room_id=${room}::uuid`;
  assert.deepEqual(inventory, { capacity: 1, held: 1, confirmed: 0 });

  const event = randomUUID();
  const eventType = "sl00.inventory-probe";
  function insertOutbox(tx) {
    return tx.$executeRaw`INSERT INTO outbox(id,event_type,aggregate_id,aggregate_version,payload)
      VALUES (${event}::uuid,${eventType},${room}::uuid,1,'{"fixture":true}')`;
  }
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.$executeRaw`UPDATE inventory_day SET version=2 WHERE room_id=${room}::uuid`;
    await insertOutbox(tx);
    throw new Error("intentional rollback");
  }), /intentional rollback/);
  const [rolledBack] = await prisma.$queryRaw`SELECT version FROM inventory_day WHERE room_id=${room}::uuid`;
  assert.equal(rolledBack.version, 1);
  assert.deepEqual(await prisma.$queryRaw`SELECT id FROM outbox WHERE id=${event}::uuid`, []);
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`UPDATE inventory_day SET version=2 WHERE room_id=${room}::uuid`;
    await insertOutbox(tx);
  });

  const boss = new PgBoss({ connectionString });
  boss.on("error", error => console.error(error.message));
  await boss.start();
  try {
    const queue = "sl00-outbox-probe";
    await boss.createQueue(queue);
    const [committed] = await prisma.$queryRaw`SELECT id FROM outbox WHERE id=${event}::uuid AND dispatched_at IS NULL`;
    assert.ok(committed);
    const id = await boss.send(queue, { outboxId: committed.id });
    assert.ok(id);
    const [job] = await boss.fetch(queue, { batchSize: 1 });
    assert.deepEqual(job.data, { outboxId: event });
    await boss.complete(queue, job.id);
    await prisma.$executeRaw`UPDATE outbox SET dispatched_at=clock_timestamp() WHERE id=${event}::uuid`;
    const [dispatched] = await prisma.$queryRaw`SELECT dispatched_at IS NOT NULL AS dispatched FROM outbox WHERE id=${event}::uuid`;
    assert.equal(dispatched.dispatched, true);
  } finally {
    await boss.stop();
  }
});
